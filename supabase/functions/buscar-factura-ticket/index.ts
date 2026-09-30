import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const errorResponse = (message: string, status = 200, details?: unknown) =>
  jsonResponse({ success: false, error: message, message, details }, status);

const INVOICE_COLUMNS =
  "id, sale_id, uuid_cfdi, facturama_id, xml_url, pdf_url, status, total, created_at";

const MEXICO_TIME_ZONE = "America/Mexico_City";
const STALE_CLAIM_MS = 3 * 60 * 1000;
const FACTURAMA_TIMEOUT_MS = 15000;

const parseTicketAmount = (value: unknown) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;

  const cleaned = String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[^\d,.-]/g, "");

  if (!cleaned) return NaN;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;

  if (lastComma >= 0 && lastDot >= 0) {
    const decimalSep = lastComma > lastDot ? "," : ".";
    const thousandsSep = decimalSep === "," ? "." : ",";
    normalized = cleaned.split(thousandsSep).join("").replace(decimalSep, ".");
  } else {
    const sep = lastComma >= 0 ? "," : lastDot >= 0 ? "." : "";

    if (sep) {
      const parts = cleaned.split(sep);
      const decimalPart = parts[parts.length - 1];

      if (parts.length > 2) {
        const integerPart = parts.slice(0, -1).join("");
        normalized = decimalPart.length > 0 && decimalPart.length <= 2
          ? `${integerPart}.${decimalPart}`
          : parts.join("");
      } else if (decimalPart.length === 3 && parts[0].length <= 3) {
        normalized = parts.join("");
      } else {
        normalized = cleaned.replace(sep, ".");
      }
    }
  }

  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : NaN;
};

const firstString = (...values: unknown[]) => {
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return "";
};

const isActiveInvoiceStatus = (status: unknown) =>
  !["CANCELADO", "CANCELLED", "ANULADO"].includes(String(status ?? "ACTIVO").toUpperCase());

const isMissingFacturadoAtColumn = (error: any) =>
  /facturado_at/i.test(`${error?.message || ""}`) || String(error?.code || "") === "42703";

// ─── RECUPERACIÓN DESDE FACTURAMA ─────────────────────────────────────
// Solo se ejecuta cuando localmente NO existe factura activa (camino que hoy
// termina en error). Si la factura local existe, esta ruta ni se toca.

type FacturamaConfig = {
  baseUrl: string;
  user: string;
  password: string;
  ready: boolean;
};

type FacturamaResponse = {
  ok: boolean;
  status: number;
  body: any;
  networkError: boolean;
  errorMessage?: string;
};

type RecoveryOutcome =
  | { status: "found"; invoice: any }
  | { status: "not_found" }
  | { status: "unknown"; reason: string };

const getFacturamaConfig = (): FacturamaConfig => {
  const baseUrl = (Deno.env.get("FACTURAMA_API_URL") || "https://api.facturama.mx").replace(/\/+$/, "");
  const user = Deno.env.get("FACTURAMA_USER") || (baseUrl.includes("sandbox") ? "NexumPos" : "");
  const password = Deno.env.get("FACTURAMA_PASSWORD") || (baseUrl.includes("sandbox") ? "NexumPos" : "");

  return { baseUrl, user, password, ready: Boolean(user && password) };
};

const facturamaHeaders = (cfg: FacturamaConfig): Record<string, string> => ({
  Authorization: `Basic ${btoa(`${cfg.user}:${cfg.password}`)}`,
  "Content-Type": "application/json",
});

const timeoutSignal = (): AbortSignal | undefined => {
  try {
    return AbortSignal.timeout(FACTURAMA_TIMEOUT_MS);
  } catch {
    return undefined;
  }
};

const facturamaRequest = async (url: string, headers: Record<string, string>): Promise<FacturamaResponse> => {
  try {
    const res = await fetch(url, { headers, signal: timeoutSignal() });
    const text = await res.text();

    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { rawText: text };
    }

    return { ok: res.ok, status: res.status, body, networkError: false };
  } catch (err: any) {
    return { ok: false, status: 0, body: null, networkError: true, errorMessage: err?.message };
  }
};

const formatMexicoDate = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: MEXICO_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);

  const getPart = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${getPart("day")}/${getPart("month")}/${getPart("year")}`;
};

const normalizeCandidateList = (body: any): any[] => {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.Results)) return body.Results;
  if (Array.isArray(body?.results)) return body.results;
  if (Array.isArray(body?.Data)) return body.Data;
  if (Array.isArray(body?.data)) return body.data;
  return [];
};

const decodeBase64Utf8 = (value: string) => {
  try {
    const binary = atob(String(value).replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return "";
  }
};

const extractSatUuidFromXml = (xml: string) => {
  const match = xml.match(
    /UUID="([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})"/,
  );
  return match ? match[1].toUpperCase() : "";
};

const xmlHasFolio = (xml: string, folio: string) =>
  Boolean(folio) && new RegExp(`Folio="${folio}"`, "i").test(xml);

const getCfdiUuid = (data: any) =>
  firstString(
    data?.Uuid,
    data?.uuid,
    data?.UUID,
    data?.FolioFiscal,
    data?.Complement?.TaxStamp?.Uuid,
    data?.Complement?.TaxStamp?.UUID,
    data?.Complements?.TaxStamp?.Uuid,
    data?.Complements?.TaxStamp?.UUID,
  );

const isCancelledCandidate = (item: any) => {
  const status = firstString(item?.Status, item?.status, item?.CfdiStatus, item?.cfdiStatus).toUpperCase();
  return ["CANCELADO", "CANCELLED", "ANULADO", "C"].includes(status);
};

const candidateMatchesTicket = (item: any, folio: string, dbTotal: number) => {
  const total = parseTicketAmount(item?.Total ?? item?.total);
  if (!Number.isFinite(total) || Math.abs(total - dbTotal) > 0.01) return false;
  if (isCancelledCandidate(item)) return false;

  const itemFolio = firstString(item?.Folio, item?.folio).toUpperCase();
  if (itemFolio && folio && itemFolio !== folio) return false;

  return true;
};

const searchFacturamaCandidates = async (
  cfg: FacturamaConfig,
  folio: string,
  sale: any,
  dbTotal: number,
): Promise<{ authenticated: boolean; candidates: any[] }> => {
  const headers = facturamaHeaders(cfg);
  const saleDate = new Date(sale.created_at);
  const dateStart = formatMexicoDate(new Date(saleDate.getTime() - 24 * 60 * 60 * 1000));
  const dateEnd = formatMexicoDate(new Date(saleDate.getTime() + 24 * 60 * 60 * 1000));

  const urls = [
    `${cfg.baseUrl}/api-lite/cfdis?Type=issuedLite&Folio=${encodeURIComponent(folio)}&Page=0`,
    `${cfg.baseUrl}/cfdi?Type=issuedLite&Folio=${encodeURIComponent(folio)}&Page=0`,
    `${cfg.baseUrl}/api-lite/cfdis?Type=issuedLite&dateStart=${encodeURIComponent(dateStart)}&dateEnd=${encodeURIComponent(dateEnd)}&Page=0`,
    `${cfg.baseUrl}/cfdi?Type=issuedLite&dateStart=${encodeURIComponent(dateStart)}&dateEnd=${encodeURIComponent(dateEnd)}&Page=0`,
  ];

  let authenticated = false;
  const candidates: any[] = [];

  for (const url of urls) {
    const res = await facturamaRequest(url, headers);

    if (res.status === 401 || res.status === 403) {
      console.error("Facturama rechazo las credenciales al buscar CFDI:", { url, status: res.status });
      return { authenticated: false, candidates };
    }

    if (!res.ok) continue;

    authenticated = true;
    candidates.push(...normalizeCandidateList(res.body));
  }

  return { authenticated, candidates };
};

const persistRecoveredInvoice = async (
  supabase: any,
  params: {
    sale: any;
    uuid: string;
    facturamaId: string;
    emisorRfc: string;
    receiverRfc: string;
    xmlBase64: string | null;
    pdfBase64: string | null;
    dbTotal: number;
  },
): Promise<any | null> => {
  const record = {
    sale_id: params.sale.id,
    user_id: params.sale.user_id,
    uuid_cfdi: params.uuid || params.facturamaId,
    facturama_id: params.facturamaId || null,
    emisor_rfc: params.emisorRfc || "",
    cliente_rfc: params.receiverRfc || "",
    xml_url: params.xmlBase64 || null,
    pdf_url: params.pdfBase64 || null,
    total: params.dbTotal,
    status: "VIGENTE",
  };

  const { data: inserted, error } = await supabase
    .from("invoices")
    .insert([record])
    .select(INVOICE_COLUMNS)
    .single();

  if (!error && inserted) {
    console.warn("Factura recuperada desde Facturama y guardada localmente:", {
      sale_id: params.sale.id,
      uuid_cfdi: record.uuid_cfdi,
      facturama_id: record.facturama_id,
    });
    return inserted;
  }

  if (String(error?.code) === "23505") {
    const { data: rows } = await supabase
      .from("invoices")
      .select(INVOICE_COLUMNS)
      .eq("sale_id", params.sale.id)
      .order("created_at", { ascending: false })
      .limit(10);
    return (rows || []).find((row: any) => isActiveInvoiceStatus(row.status)) ?? null;
  }

  console.error("No se pudo guardar la factura recuperada desde Facturama:", {
    sale_id: params.sale.id,
    error,
  });
  return null;
};

const recoverInvoiceFromFacturama = async (
  supabase: any,
  sale: any,
  dbTotal: number,
): Promise<RecoveryOutcome> => {
  const cfg = getFacturamaConfig();

  if (!cfg.ready) {
    return { status: "unknown", reason: "credenciales_facturama_no_configuradas" };
  }

  const folio = firstString(sale.ticket_uuid).substring(0, 8).toUpperCase();
  const { authenticated, candidates } = await searchFacturamaCandidates(cfg, folio, sale, dbTotal);

  if (!authenticated) {
    return { status: "unknown", reason: "facturama_sin_respuesta_autenticada" };
  }

  const withExactFolio = candidates.filter(
    (item) => firstString(item?.Folio, item?.folio).toUpperCase() === folio,
  );
  const matched =
    withExactFolio.find((item) => candidateMatchesTicket(item, folio, dbTotal)) ??
    candidates.find((item) => candidateMatchesTicket(item, folio, dbTotal));

  if (!matched) {
    console.warn("Facturama respondio que no existe CFDI para el ticket:", { sale_id: sale.id, folio });
    return { status: "not_found" };
  }

  const facturamaId = firstString(matched?.Id, matched?.id, matched?.CfdiId, matched?.cfdiId, matched?.ResourceId);
  const headers = facturamaHeaders(cfg);

  let detail: any = null;
  if (facturamaId) {
    const detailRes = await facturamaRequest(`${cfg.baseUrl}/api-lite/cfdis/${facturamaId}`, headers);
    if (detailRes.ok && detailRes.body) detail = detailRes.body;
  }

  let xmlBase64: string | null = null;
  let pdfBase64: string | null = null;

  if (facturamaId) {
    const xmlRes = await facturamaRequest(`${cfg.baseUrl}/cfdi/xml/issuedLite/${facturamaId}`, headers);
    if (xmlRes.ok && xmlRes.body?.Content) xmlBase64 = xmlRes.body.Content;

    const pdfRes = await facturamaRequest(`${cfg.baseUrl}/cfdi/pdf/issuedLite/${facturamaId}`, headers);
    if (pdfRes.ok && pdfRes.body?.Content) pdfBase64 = pdfRes.body.Content;
  }

  // Validación dura: el folio del ticket debe estar dentro del CFDI.
  const xmlText = xmlBase64 ? decodeBase64Utf8(xmlBase64) : "";
  const candidateFolio = firstString(matched?.Folio, matched?.folio, detail?.Folio).toUpperCase();

  if (xmlText) {
    if (!xmlHasFolio(xmlText, folio)) {
      console.warn("Candidato descartado: el XML no contiene el folio del ticket:", {
        sale_id: sale.id,
        folio,
        facturamaId,
      });
      return { status: "unknown", reason: "candidato_no_verificado" };
    }
  } else if (candidateFolio !== folio) {
    // Sin XML no podemos verificar; no se inserta ni se libera el claim.
    return { status: "unknown", reason: "candidato_no_verificado" };
  }

  const uuid = firstString(
    extractSatUuidFromXml(xmlText),
    getCfdiUuid(detail),
    getCfdiUuid(matched),
  );

  if (!uuid && !facturamaId) {
    return { status: "unknown", reason: "cfdi_sin_identificador" };
  }

  const emisorRfc = firstString(detail?.Issuer?.Rfc, detail?.Rfc, matched?.Issuer?.Rfc, matched?.Rfc);
  const receiverRfc = firstString(detail?.Receiver?.Rfc, matched?.Receiver?.Rfc);

  const invoice = await persistRecoveredInvoice(supabase, {
    sale,
    uuid,
    facturamaId,
    emisorRfc,
    receiverRfc,
    xmlBase64,
    pdfBase64,
    dbTotal,
  });

  if (!invoice) {
    return { status: "unknown", reason: "no_se_pudo_guardar_localmente" };
  }

  return { status: "found", invoice };
};

// Liberación automática. Requiere LAS TRES condiciones:
// 1) Facturama autenticado respondio que NO existe el CFDI (la llama el caller).
// 2) Revisión final: no existe ninguna factura activa localmente.
// 3) El claim es viejo (>= 3 min desde facturado_at), para no pisar un timbrado en vuelo.
const autoReleaseStaleClaim = async (supabase: any, sale: any): Promise<boolean> => {
  if (!sale.facturado) return false;

  const { data: rows, error: listErr } = await supabase
    .from("invoices")
    .select("id, status")
    .eq("sale_id", sale.id)
    .order("created_at", { ascending: false })
    .limit(10);

  if (listErr) {
    console.warn("No se pudo revalidar invoices antes de auto-liberar:", { sale_id: sale.id, listErr });
    return false;
  }

  if ((rows || []).some((row: any) => isActiveInvoiceStatus(row.status))) {
    return false;
  }

  const { data: claimRow, error: claimErr } = await supabase
    .from("sales")
    .select("facturado_at")
    .eq("id", sale.id)
    .maybeSingle();

  if (claimErr) {
    console.warn("No se pudo leer facturado_at (¿falta la migracion?). No se auto-libera:", {
      sale_id: sale.id,
      claimErr,
    });
    return false;
  }

  const claimedAt = Date.parse(String(claimRow?.facturado_at ?? ""));
  if (!Number.isFinite(claimedAt) || Date.now() - claimedAt < STALE_CLAIM_MS) {
    console.warn("Claim reciente o sin fecha; no se auto-libera:", { sale_id: sale.id, claimedAt });
    return false;
  }

  let { error: releaseErr } = await supabase
    .from("sales")
    .update({ facturado: false, facturado_at: null })
    .eq("id", sale.id)
    .eq("facturado", true);

  if (releaseErr && isMissingFacturadoAtColumn(releaseErr)) {
    ({ error: releaseErr } = await supabase
      .from("sales")
      .update({ facturado: false })
      .eq("id", sale.id)
      .eq("facturado", true));
  }

  if (releaseErr) {
    console.error("No se pudo auto-liberar el ticket:", { sale_id: sale.id, releaseErr });
    return false;
  }

  console.warn("Ticket auto-liberado para volver a facturar:", { sale_id: sale.id });
  return true;
};

const buildSuccessResponse = (invoice: any, sale: any) => {
  const uuid = firstString(invoice.uuid_cfdi);
  const facturamaId = firstString(invoice.facturama_id, uuid, invoice.id);

  return jsonResponse({
    success: true,
    invoice: {
      id: facturamaId,
      facturama_id: invoice.facturama_id,
      uuid,
      xml_url: invoice.xml_url,
      pdf_url: invoice.pdf_url,
      status: invoice.status,
      total: invoice.total,
      created_at: invoice.created_at,
    },
    sale: {
      id: sale.id,
      ticket_uuid: sale.ticket_uuid,
      total: sale.total,
      created_at: sale.created_at,
      facturado: sale.facturado,
    },
  });
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    const body = await req.json();
    const folio = String(body?.folio ?? "").trim();
    const pin = String(body?.pin ?? "").trim().toUpperCase();
    const inputTotal = parseTicketAmount(body?.total);

    if (!folio || !pin || !Number.isFinite(inputTotal)) {
      return errorResponse("Captura folio, PIN y monto total del ticket.");
    }

    if (!/^\d+$/.test(folio)) {
      return errorResponse("El folio del ticket no tiene un formato valido.");
    }

    const { data: sale, error: saleErr } = await supabase
      .from("sales")
      .select("id, ticket_uuid, pin_facturacion, total, created_at, facturado, user_id")
      .eq("id", folio)
      .eq("pin_facturacion", pin)
      .maybeSingle();

    if (saleErr) {
      console.error("Error consultando ticket para recuperar factura:", { folio, saleErr });
      return errorResponse("No se pudo consultar el ticket. Intenta de nuevo.");
    }

    if (!sale) {
      return errorResponse("No encontramos un ticket con ese folio y PIN.");
    }

    const dbTotal = parseTicketAmount(sale.total);
    if (!Number.isFinite(dbTotal) || Math.abs(dbTotal - inputTotal) > 0.01) {
      return errorResponse("El monto ingresado no coincide con el registrado en el ticket.");
    }

    const { data: invoices, error: invoiceErr } = await supabase
      .from("invoices")
      .select(INVOICE_COLUMNS)
      .eq("sale_id", sale.id)
      .order("created_at", { ascending: false })
      .limit(10);

    if (invoiceErr) {
      console.error("Error consultando factura previa:", { sale_id: sale.id, invoiceErr });
      return errorResponse("No se pudo consultar la factura emitida. Intenta de nuevo.");
    }

    const invoice = (invoices || []).find((candidate: any) => isActiveInvoiceStatus(candidate.status));

    if (invoice) {
      return buildSuccessResponse(invoice, sale);
    }

    // ─── Ruta de error preexistente: facturado sin factura local ────
    if (!sale.facturado) {
      return errorResponse("Este ticket no tiene una factura emitida. Facturalo desde el portal.");
    }

    const recovery = await recoverInvoiceFromFacturama(supabase, sale, dbTotal);

    if (recovery.status === "found") {
      return buildSuccessResponse(recovery.invoice, sale);
    }

    if (recovery.status === "not_found") {
      const released = await autoReleaseStaleClaim(supabase, sale);

      if (released) {
        return errorResponse("Ticket habilitado para facturar. Vuelve a buscarlo con folio, PIN y monto para continuar.", 200, {
          sale_id: sale.id,
          auto_released: true,
        });
      }

      return errorResponse(
        "Este ticket ya fue facturado, pero no encontramos el CFDI descargable. Contacta soporte con folio, PIN y monto.",
        200,
        { sale_id: sale.id },
      );
    }

    console.warn("Recuperacion de CFDI inconclusa:", { sale_id: sale.id, reason: recovery.reason });
    return errorResponse(
      "Este ticket esta en proceso de facturacion y no pudimos verificar el CFDI con Facturama. Espera un minuto y vuelve a intentarlo; si persiste, contacta soporte con folio, PIN y monto.",
      200,
      { sale_id: sale.id, reason: recovery.reason },
    );
  } catch (err: any) {
    console.error("Error inesperado en buscar-factura-ticket:", err);
    return errorResponse(err.message || "Error inesperado al recuperar la factura.", 500);
  }
});
