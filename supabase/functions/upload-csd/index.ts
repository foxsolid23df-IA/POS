import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const normalizePostalCode = (value: unknown) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length >= 5 ? digits.slice(0, 5) : "";
};

const normalizeRfc = (value: unknown) => String(value ?? "").trim().toUpperCase();

const parseJsonSafe = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    return { rawText: text };
  }
};

const flattenModelState = (modelState: unknown): string => {
  if (!modelState) return "";
  if (Array.isArray(modelState)) {
    return modelState.map((item) => flattenModelState(item)).filter(Boolean).join(", ");
  }
  if (typeof modelState === "object") {
    return Object.values(modelState as Record<string, unknown>)
      .map((value) => flattenModelState(value))
      .filter(Boolean)
      .join(", ");
  }
  return String(modelState);
};

const buildFacturamaError = (
  prefix: string,
  status: number,
  data: any,
) => {
  const details =
    flattenModelState(data?.ModelState) ||
    data?.Message ||
    data?.message ||
    data?.rawText ||
    "";
  return details ? `${prefix} (HTTP ${status}): ${details}` : `${prefix} (HTTP ${status}).`;
};

// Facturama responde "Ya existe" (o variantes) cuando el RFC ya tiene un CSD
// registrado y hay que actualizarlo en lugar de volver a registrarlo.
const isAlreadyRegistered = (data: unknown) => {
  const text = JSON.stringify(data ?? {}).toLowerCase();
  return [
    "ya existe",
    "ya se encuentra registrado",
    "already exists",
    "already registered",
    "duplicad",
  ].some((token) => text.includes(token));
};

type CsdPayload = {
  Rfc: string;
  Certificate: string;
  PrivateKey: string;
  PrivateKeyPassword: string;
};

const callFacturamaCsd = async (
  baseUrl: string,
  credentials: string,
  method: "POST" | "PUT",
  payload: CsdPayload,
) => {
  const url = method === "POST"
    ? `${baseUrl}/api-lite/csds`
    : `${baseUrl}/api-lite/csds/${encodeURIComponent(payload.Rfc)}`;

  const res = await fetch(url, {
    method,
    headers: {
      "Authorization": `Basic ${credentials}`,
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  return { res, data: parseJsonSafe(text) };
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    const baseUrl = Deno.env.get("FACTURAMA_API_URL") || "https://api.facturama.mx";
    const facturamaUser = Deno.env.get("FACTURAMA_USER") || (baseUrl.includes("sandbox") ? "NexumPos" : "");
    const facturamaPassword = Deno.env.get("FACTURAMA_PASSWORD") || (baseUrl.includes("sandbox") ? "NexumPos" : "");

    if (!facturamaUser || !facturamaPassword) {
      return new Response(
        JSON.stringify({ error: "Las credenciales de Facturama (FACTURAMA_USER / FACTURAMA_PASSWORD) no están configuradas." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const encodedCredentials = btoa(`${facturamaUser}:${facturamaPassword}`);

    // Obtener Payload del cliente
    // Se espera que envie los archivos `.cer` y `.key` convertidos a Base64 sin prefijos
    const body = await req.json();
    const {
      rfc,
      razon_social,
      regimen_fiscal,
      codigo_postal,
      sucursal_nombre,
      cer_base64,
      key_base64,
      password
    } = body;

    const issuerRfc = normalizeRfc(rfc);
    const issuerPostalCode = normalizePostalCode(codigo_postal);

    if (!issuerRfc || !razon_social || !regimen_fiscal || !codigo_postal || !cer_base64 || !key_base64 || !password) {
      return new Response(
        JSON.stringify({ error: "Faltan datos obligatorios o los archivos CSD no se proporcionaron." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!issuerPostalCode) {
      return new Response(
        JSON.stringify({ error: "El código postal del emisor debe contener 5 dígitos." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Obtener User del request (para asociar el emisor)
    const authHeader = req.headers.get("Authorization");
    console.log("Authorization Header recibido en function:", authHeader ? "Presente" : "Faltante");

    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Auth header" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      console.error("Error validando usuario Supabase Auth:", authError);
      return new Response(JSON.stringify({
        error: "Unauthorized Supabase Auth",
        details: authError,
        tokenReceived: token ? `${token.substring(0, 10)}...` : "none"
      }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    console.log("Usuario autenticado exitosamente:", user.email, "ID:", user.id);

    // 2. Enviar a Facturama (API Lite -> CSDs)
    const facturamaPayload: CsdPayload = {
      Rfc: issuerRfc,
      Certificate: cer_base64,
      PrivateKey: key_base64,
      PrivateKeyPassword: password
    };

    console.log(`Enviando CSD a Facturama para RFC: ${facturamaPayload.Rfc}`);

    // POST /api-lite/csds (registro inicial)
    const registerAttempt = await callFacturamaCsd(baseUrl, encodedCredentials, "POST", facturamaPayload);

    let csdData = registerAttempt.data;
    let csdAction: "created" | "updated" = "created";

    if (!registerAttempt.res.ok) {
      const registerError = buildFacturamaError("Error registrando CSD", registerAttempt.res.status, registerAttempt.data);

      // Si el RFC ya tiene un CSD (p. ej. certificado renovado o vencido), Facturama
      // exige actualizarlo con PUT /api-lite/csds/{rfc} en lugar de fallar.
      console.warn(`Registro de CSD rechazado para RFC ${issuerRfc}. Intentando actualización (PUT).`, registerError);

      const updateAttempt = await callFacturamaCsd(baseUrl, encodedCredentials, "PUT", facturamaPayload);

      if (!updateAttempt.res.ok) {
        const updateError = buildFacturamaError("Error actualizando CSD", updateAttempt.res.status, updateAttempt.data);
        const message = isAlreadyRegistered(registerAttempt.data) || updateError === registerError
          ? updateError
          : `${registerError}. ${updateError}`;

        console.error("Facturama rechazó el CSD (registro y actualización):", {
          rfc: issuerRfc,
          registerStatus: registerAttempt.res.status,
          updateStatus: updateAttempt.res.status,
        });

        return new Response(
          JSON.stringify({
            success: false,
            message,
            raw: { register: registerAttempt.data, update: updateAttempt.data }
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      csdData = updateAttempt.data;
      csdAction = "updated";
      console.log(`CSD actualizado en Facturama para RFC ${issuerRfc}.`);
    }

    // 3. Guardar/actualizar el emisor en BD (NO guardamos cer_base64, key_base64 ni password)
    const { data: existingIssuer, error: existingError } = await supabase
      .from("billing_issuers")
      .select("id")
      .eq("user_id", user.id)
      .eq("rfc", issuerRfc)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (existingError) {
      console.error("Error buscando emisor existente:", existingError);
      return new Response(
        JSON.stringify({
          error: "El CSD se cargó en Facturama, pero no se pudo consultar el emisor en la BD local.",
          details: existingError,
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const issuerFields = {
      rfc: issuerRfc,
      razon_social: String(razon_social).trim().toUpperCase(),
      regimen_fiscal: regimen_fiscal,
      codigo_postal: issuerPostalCode,
      sucursal_nombre: sucursal_nombre || null,
      is_csd_loaded: true,
      updated_at: new Date().toISOString(),
    };

    const issuerQuery = existingIssuer
      ? supabase
        .from("billing_issuers")
        .update(issuerFields)
        .eq("id", existingIssuer.id)
        .select()
        .single()
      : supabase
        .from("billing_issuers")
        .insert({ user_id: user.id, ...issuerFields })
        .select()
        .single();

    const { data: issuer, error: dbError } = await issuerQuery;

    if (dbError) {
      console.error("Error guardando en Supabase billing_issuers:", dbError);
      return new Response(JSON.stringify({
        error: "Sellos cargados en SAT/Facturama pero error guardando en BD local.",
        details: dbError,
        facturamaResponse: csdData
      }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({
      success: true,
      created: csdAction === "created",
      updated: csdAction === "updated",
      issuer,
      csd_expiration: csdData?.CsdExpirationDate || null,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error: any) {
    console.error("Error inesperado en upload-csd:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
