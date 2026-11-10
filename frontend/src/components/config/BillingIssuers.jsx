import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../supabase";
import { useAuth } from "../../hooks/useAuth";
import BillingPortalModal from "./BillingPortalModal";

const REGIMENES_FISCALES = [
  { value: "601", label: "601 - General de Ley Personas Morales" },
  { value: "603", label: "603 - Personas Morales con Fines no Lucrativos" },
  { value: "606", label: "606 - Arrendamiento" },
  {
    value: "612",
    label:
      "612 - Personas Físicas con Actividades Empresariales y Profesionales",
  },
  { value: "621", label: "621 - Incorporación Fiscal" },
  { value: "626", label: "626 - Régimen Simplificado de Confianza" },
  { value: "625", label: "625 - Régimen de las Actividades Empresariales con Ingresos a Través de Plataformas Tecnológicas" },
];

export default function BillingIssuers() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [issuers, setIssuers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPortalModal, setShowPortalModal] = useState(false);
  const [selectedIssuer, setSelectedIssuer] = useState(null);
  const [editingIssuer, setEditingIssuer] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    rfc: "",
    razonSocial: "",
    regimenFiscal: "612",
    codigoPostal: "",
    branchName: "Matriz principal",
    password: "",
  });

  const [files, setFiles] = useState({
    cer: null,
    key: null,
    cerBase64: "",
    keyBase64: "",
  });
  const [fileErrors, setFileErrors] = useState({
    cer: "",
    key: "",
  });

  const cerInputRef = useRef(null);
  const keyInputRef = useRef(null);

  // En edición solo se envían archivos a Facturama si el usuario cargó un CSD nuevo.
  const hasPendingCsdFiles = Boolean(
    files.cer || files.key || formData.password.trim(),
  );

  const resetIssuerForm = () => {
    setFormData({
      rfc: "",
      razonSocial: "",
      regimenFiscal: "612",
      codigoPostal: "",
      branchName: "Matriz principal",
      password: "",
    });
    setFiles({ cer: null, key: null, cerBase64: "", keyBase64: "" });
    setFileErrors({ cer: "", key: "" });
  };

  const closeIssuerModal = () => {
    setShowModal(false);
    setEditingIssuer(null);
    resetIssuerForm();
  };

  const openCreateModal = () => {
    setEditingIssuer(null);
    resetIssuerForm();
    setShowModal(true);
  };

  const openEditModal = (issuer) => {
    setEditingIssuer(issuer);
    setFormData({
      rfc: issuer.rfc || "",
      razonSocial: issuer.razon_social || "",
      regimenFiscal: issuer.regimen_fiscal || "612",
      codigoPostal: issuer.codigo_postal || "",
      branchName: issuer.sucursal_nombre || issuer.branch_name || "Matriz principal",
      password: "",
    });
    setFiles({ cer: null, key: null, cerBase64: "", keyBase64: "" });
    setFileErrors({ cer: "", key: "" });
    setShowModal(true);
  };

  const arrayBufferToBase64 = (buffer) => {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = "";

    for (let index = 0; index < bytes.length; index += chunkSize) {
      const chunk = bytes.subarray(index, index + chunkSize);
      binary += String.fromCharCode(...chunk);
    }

    return window.btoa(binary);
  };

  const readFileAsBase64 = (file) =>
    new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("Archivo CSD no seleccionado."));
        return;
      }

      if (file.size <= 0) {
        reject(new Error(`El archivo ${file.name} esta vacio.`));
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const buffer = event.target.result;
        if (!buffer) {
          reject(new Error(`No se pudo leer el archivo ${file.name}.`));
          return;
        }

        try {
          resolve(arrayBufferToBase64(buffer));
        } catch (error) {
          reject(new Error(`No se pudo convertir el archivo ${file.name}.`));
        }
      };
      reader.onerror = () => reject(new Error(`No se pudo leer el archivo ${file.name}.`));
      reader.readAsArrayBuffer(file);
    });

  const formatCsdExpiration = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("es-MX", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  useEffect(() => {
    fetchIssuers();
  }, []);

  const fetchIssuers = async () => {
    try {
      setLoading(true);
      // Traer emisores y sus portales asociados para el logo
      const { data, error } = await supabase
        .from("billing_issuers")
        .select("*, billing_portals(logo_url)")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setIssuers(data || []);
    } catch (error) {
      console.error("Error al cargar emisores:", error);
      alert("No se pudieron cargar los emisores.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e, type) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size <= 0) {
      const message = `El archivo ${file.name} esta vacio. Descargue o seleccione nuevamente el archivo CSD correcto.`;
      setFiles((prev) => ({
        ...prev,
        [type]: null,
        [`${type}Base64`]: "",
      }));
      setFileErrors((prev) => ({
        ...prev,
        [type]: message,
      }));
      e.target.value = "";
      alert(message);
      return;
    }

    setFileErrors((prev) => ({
      ...prev,
      [type]: "",
    }));

    setFiles((prev) => ({
      ...prev,
      [type]: file,
      [`${type}Base64`]: "",
    }));

    readFileAsBase64(file)
      .then((base64String) => {
        setFiles((prev) => ({
          ...prev,
          [type]: file,
          [`${type}Base64`]: base64String,
        }));
      })
      .catch((error) => {
      setFiles((prev) => ({
        ...prev,
        [type]: null,
        [`${type}Base64`]: "",
      }));
        const message = error.message || `No se pudo leer el archivo .${type}. Intente cargarlo nuevamente.`;
        setFileErrors((prev) => ({
          ...prev,
          [type]: message,
        }));
        e.target.value = "";
        alert(message);
      });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "password" ? value : value.toUpperCase(),
    }));
  };

  const handleDelete = async (id) => {
    if (
      !window.confirm(
        "¿Está seguro de eliminar este emisor? El CSD seguirá registrado en Facturama y se reutilizará al volver a darlo de alta.",
      )
    )
      return;

    try {
      setLoading(true);
      const { error } = await supabase
        .from("billing_issuers")
        .delete()
        .eq("id", id);
      if (error) throw error;
      fetchIssuers();
    } catch (error) {
      console.error("Error eliminando emisor:", error);
      alert("Error eliminando el emisor.");
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const normalizedPostalCode = formData.codigoPostal.replace(/\D/g, "").slice(0, 5);

    if (
      !formData.rfc.trim() ||
      !formData.razonSocial.trim() ||
      !formData.regimenFiscal.trim() ||
      !normalizedPostalCode
    ) {
      alert("Por favor rellene todos los campos obligatorios del contribuyente.");
      return;
    }

    if (normalizedPostalCode.length !== 5) {
      alert("El código postal debe contener 5 dígitos.");
      return;
    }

    const hasNewCsd = Boolean(
      files.cer || files.key || formData.password.trim(),
    );

    if (!editingIssuer && (!files.cer || !files.key || !formData.password.trim())) {
      alert(
        "Por favor cargue los archivos .cer y .key, además de la contraseña.",
      );
      return;
    }

    if (
      editingIssuer &&
      hasNewCsd &&
      (!files.cer || !files.key || !formData.password.trim())
    ) {
      alert(
        "Para renovar el CSD cargue el archivo .cer, el archivo .key y la contraseña del certificado.",
      );
      return;
    }

    try {
      setIsSubmitting(true);

      // Edición sin CSD nuevo: solo se actualizan los datos fiscales.
      if (editingIssuer && !hasNewCsd) {
        const { error } = await supabase
          .from("billing_issuers")
          .update({
            razon_social: formData.razonSocial.toUpperCase(),
            regimen_fiscal: formData.regimenFiscal,
            codigo_postal: normalizedPostalCode,
            sucursal_nombre: formData.branchName || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingIssuer.id);

        if (error) throw error;

        alert("Emisor actualizado correctamente.");
        closeIssuerModal();
        fetchIssuers();
        return;
      }

      const cerBase64 = files.cerBase64 || await readFileAsBase64(files.cer);
      const keyBase64 = files.keyBase64 || await readFileAsBase64(files.key);

      if (cerBase64 !== files.cerBase64 || keyBase64 !== files.keyBase64) {
        setFiles((prev) => ({
          ...prev,
          cerBase64,
          keyBase64,
        }));
      }

      const response = await supabase.functions.invoke("upload-csd", {
        body: {
          rfc: formData.rfc,
          cer_base64: cerBase64,
          key_base64: keyBase64,
          password: formData.password,
          razon_social: formData.razonSocial,
          regimen_fiscal: formData.regimenFiscal,
          codigo_postal: normalizedPostalCode,
          sucursal_nombre: formData.branchName,
        },
      });

      console.log("Edge Function response:", {
        data: response.data,
        error: response.error,
      });

      // Si hay error del relay o HTTP, intentar leer el body real
      if (response.error) {
        // response.data puede tener el JSON del body aunque haya error HTTP
        const serverMsg =
          response.data?.error ||
          response.data?.message ||
          response.data?.details?.message ||
          null;

        if (serverMsg) {
          throw new Error(serverMsg);
        }

        // Fallback: intentar leer el contexto del error
        let contextMsg = response.error.message;
        if (response.error.context) {
          try {
            const ctx = await response.error.context.json();
            contextMsg = ctx.error || ctx.message || contextMsg;
          } catch (_) {
            /* no parseable */
          }
        }
        throw new Error(contextMsg);
      }

      const result = response.data;
      if (result && result.error) {
        throw new Error(result.error);
      }
      if (result && !result.success && result.message) {
        throw new Error(result.message);
      }

      const expiration = formatCsdExpiration(result?.csd_expiration);
      const expirationNote = expiration
        ? `\nVigencia del CSD en Facturama: ${expiration}.`
        : "";

      alert(
        result?.updated
          ? `CSD actualizado en Facturama correctamente.${expirationNote}`
          : `Emisor validado y registrado exitosamente a través de Facturama.${expirationNote}`,
      );
      closeIssuerModal();
      fetchIssuers();
    } catch (error) {
      console.error("Error completo:", error);
      alert("Falló la validación del CSD: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#f7f9fc] dark:bg-slate-900">
      {/* Header */}
      <div className="p-8 lg:px-12 pt-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-slate-200 font-['Manrope'] tracking-tight">
              Datos de Emisión Fiscal
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2 font-['Inter']">
              Administración de RFCs y Certificados de Sellos Digitales (CSD)
            </p>
            <button
              type="button"
              onClick={() => navigate("/configuracion")}
              className="mt-4 flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm hover:bg-slate-100 dark:hover:bg-slate-700 transition-all text-slate-600 dark:text-slate-300 font-bold text-xs w-fit"
            >
              <span className="material-icons-outlined text-[18px]">
                arrow_back
              </span>
              <span>Regresar a Configuración</span>
            </button>
          </div>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-b from-[#003f87] to-[#0056b3] hover:from-[#004b9e] hover:to-[#0060c5] text-white rounded-xl shadow-sm transition-all duration-300 font-medium font-['Inter']"
          >
            <span className="material-icons-outlined text-[20px]">
              add_circle
            </span>
            Añadir Emisor
          </button>
        </div>

        {/* Data Table Area */}
        <div className="bg-white dark:bg-slate-800 rounded-[20px] shadow-[0_4px_24px_-8px_rgba(0,0,0,0.05)] dark:shadow-[0_4px_24px_-8px_rgba(0,0,0,0.5)] border border-slate-100 dark:border-slate-700 p-2 relative overflow-hidden">
          {loading ? (
            <div className="flex justify-center items-center py-24">
              <span className="material-icons-outlined animate-spin text-4xl text-[#003f87] dark:text-blue-400">
                autorenew
              </span>
            </div>
          ) : issuers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-slate-50 dark:bg-slate-700 rounded-full flex items-center justify-center mb-4">
                <span className="material-icons-outlined text-3xl text-slate-400 dark:text-slate-500">
                  domain_disabled
                </span>
              </div>
              <h3 className="text-lg font-['Manrope'] font-bold text-slate-800 dark:text-slate-200">
                No hay emisores configurados
              </h3>
              <p className="text-slate-500 dark:text-slate-400 font-['Inter'] max-w-sm mt-2">
                Presiona "Añadir Emisor" para registrar tu RFC y CSD para poder
                facturar.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-700 text-[#424752] dark:text-slate-300 text-sm uppercase tracking-wider font-semibold font-['Inter']">
                    <th className="p-5 pl-6">RFC</th>
                    <th className="p-5">Razón Social</th>
                    <th className="p-5">Régimen</th>
                    <th className="p-5">C.P. / Sucursal</th>
                    <th className="p-5">Logo / Portal</th>
                    <th className="p-5 text-right pr-6">Acciones</th>
                  </tr>
                </thead>
                <tbody className="font-['Inter'] text-[15px] divide-y divide-slate-50 dark:divide-slate-700">
                  {issuers.map((issuer, index) => (
                    <tr
                      key={issuer.id}
                      className="hover:bg-[#f2f4f7]/40 dark:hover:bg-slate-700/40 transition-colors group"
                    >
                      <td className="p-5 pl-6">
                        <span className="font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 px-3 py-1 rounded-md text-sm">
                          {issuer.rfc}
                        </span>
                      </td>
                      <td className="p-5 text-slate-700 dark:text-slate-300 font-medium">
                        {issuer.razon_social}
                      </td>
                      <td className="p-5 text-slate-500 dark:text-slate-400">
                        {REGIMENES_FISCALES.find(
                          (r) => r.value === issuer.regimen_fiscal,
                        )?.label || issuer.regimen_fiscal}
                      </td>
                      <td className="p-5 text-slate-500 dark:text-slate-400">
                        <div className="flex flex-col">
                          <span className="text-slate-800 dark:text-slate-300">
                            {issuer.codigo_postal}
                          </span>
                          <span className="text-sm opacity-70 dark:opacity-60">
                            {issuer.sucursal_nombre || issuer.branch_name}
                          </span>
                        </div>
                      </td>
                      <td className="p-5 text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center overflow-hidden flex-shrink-0">
                            {issuer.billing_portals?.[0]?.logo_url ? (
                              <img
                                src={issuer.billing_portals[0].logo_url}
                                alt="Logo"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="material-icons-outlined text-slate-400 dark:text-slate-500 text-[18px]">
                                image
                              </span>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              setSelectedIssuer(issuer);
                              setShowPortalModal(true);
                            }}
                            className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-[#003f87]/10 dark:hover:bg-blue-900/20 text-slate-700 dark:text-slate-300 hover:text-[#003f87] dark:hover:text-blue-400 border border-slate-200 dark:border-slate-600 rounded-lg transition-all font-medium text-xs whitespace-nowrap"
                          >
                            <span className="material-icons-outlined text-[16px]">
                              palette
                            </span>
                            Branding
                          </button>
                        </div>
                      </td>
                      <td className="p-5 text-right pr-6 gap-2 flex items-center justify-end">
                        <button
                          onClick={() => openEditModal(issuer)}
                          className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-[#003f87] dark:hover:text-blue-400 hover:bg-[#003f87]/10 dark:hover:bg-blue-900/20 transition-colors"
                          title="Editar Emisor"
                        >
                          <span className="material-icons-outlined text-[20px]">
                            edit
                          </span>
                        </button>
                        <button
                          onClick={() => handleDelete(issuer.id)}
                          className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-rose-400 dark:text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                          title="Eliminar Emisor"
                        >
                          <span className="material-icons-outlined text-[20px]">
                            delete_outline
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Glassmorphism Override */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#001a40]/40 dark:bg-slate-900/60 backdrop-blur-md"
            onClick={() => !isSubmitting && closeIssuerModal()}
          />
          <div className="relative w-full max-w-3xl bg-white dark:bg-slate-800 rounded-[24px] shadow-[0_24px_40px_-8px_rgba(0,0,0,0.1)] dark:shadow-[0_24px_40px_-8px_rgba(0,0,0,0.5)] flex flex-col font-['Inter'] animate-in fade-in zoom-in-95 duration-200 object-contain max-h-[90vh] overflow-hidden">
            {/* Header Modal */}
            <div className="px-8 py-6 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-[#ffffff] dark:bg-slate-800">
              <div>
                <h2 className="text-2xl font-bold font-['Manrope'] text-slate-800 dark:text-slate-100">
                  {editingIssuer ? "Editar Datos de Facturación" : "Cargar Datos de Facturación"}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {editingIssuer
                    ? "Actualiza los datos fiscales. Si el CSD venció o fue renovado, carga aquí los archivos nuevos."
                    : "Configura tu CSD mediante conexión segura a Facturama."}
                </p>
              </div>
              <button
                onClick={closeIssuerModal}
                className="w-8 h-8 flex items-center justify-center rounded-full text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                disabled={isSubmitting}
              >
                <span className="material-icons-outlined">close</span>
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleSubmit} className="px-8 py-6 overflow-y-auto" noValidate>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    RFC del Contribuyente
                  </label>
                  <input
                    name="rfc"
                    value={formData.rfc}
                    onChange={handleChange}
                    required
                    disabled={Boolean(editingIssuer)}
                    placeholder="Ej. EJM951010AAA"
                    className="w-full px-4 py-3 bg-[#f2f4f7] dark:bg-slate-700 border border-slate-200/50 dark:border-slate-600 rounded-xl focus:border-[#003f87] dark:focus:border-blue-500 focus:ring-4 focus:ring-[#d7e2ff] dark:focus:ring-blue-900/30 transition-all outline-none font-medium uppercase text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 disabled:opacity-70 disabled:cursor-not-allowed"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Razón Social SAT
                  </label>
                  <input
                    name="razonSocial"
                    value={formData.razonSocial}
                    onChange={handleChange}
                    required
                    placeholder="Nombre exacto registrado en SAT"
                    className="w-full px-4 py-3 bg-[#f2f4f7] dark:bg-slate-700 border border-slate-200/50 dark:border-slate-600 rounded-xl focus:border-[#003f87] dark:focus:border-blue-500 focus:ring-4 focus:ring-[#d7e2ff] dark:focus:ring-blue-900/30 transition-all outline-none font-medium text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Debe coincidir con la constancia fiscal del RFC emisor, incluyendo SA DE CV si aparece en el SAT.
                  </p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Régimen Fiscal
                  </label>
                  <select
                    name="regimenFiscal"
                    value={formData.regimenFiscal}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 bg-[#f2f4f7] dark:bg-slate-700 border border-slate-200/50 dark:border-slate-600 rounded-xl focus:border-[#003f87] dark:focus:border-blue-500 focus:ring-4 focus:ring-[#d7e2ff] dark:focus:ring-blue-900/30 transition-all outline-none font-medium text-slate-700 dark:text-slate-300"
                  >
                    {REGIMENES_FISCALES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Código Postal
                  </label>
                  <input
                    name="codigoPostal"
                    value={formData.codigoPostal}
                    onChange={handleChange}
                    required
                    maxLength={5}
                    pattern="[0-9]{5}"
                    placeholder="12345"
                    className="w-full px-4 py-3 bg-[#f2f4f7] dark:bg-slate-700 border border-slate-200/50 dark:border-slate-600 rounded-xl focus:border-[#003f87] dark:focus:border-blue-500 focus:ring-4 focus:ring-[#d7e2ff] dark:focus:ring-blue-900/30 transition-all outline-none font-medium text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Sucursal
                  </label>
                  <input
                    name="branchName"
                    value={formData.branchName}
                    onChange={handleChange}
                    placeholder="Matriz principal"
                    className="w-full px-4 py-3 bg-[#f2f4f7] dark:bg-slate-700 border border-slate-200/50 dark:border-slate-600 rounded-xl focus:border-[#003f87] dark:focus:border-blue-500 focus:ring-4 focus:ring-[#d7e2ff] dark:focus:ring-blue-900/30 transition-all outline-none font-medium text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500"
                  />
                </div>
              </div>

              {/* Uploads Zone */}
              <div className="bg-[#f7f9fc] dark:bg-slate-700/50 rounded-2xl p-6 border border-indigo-50 dark:border-blue-900/30 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4">
                  <span className="material-icons-outlined text-[#003f87]/10 dark:text-blue-400/10 text-6xl">
                    security
                  </span>
                </div>
                <div className="relative z-10 space-y-6">
                  <div>
                    <h3 className="text-base font-bold text-[#001a40] dark:text-slate-200 mb-1 font-['Manrope']">
                      Documentos Seguros CSD
                    </h3>
                    <p className="text-xs text-[#003f87] dark:text-blue-400 flex items-center gap-1.5 font-medium">
                      <span className="material-icons-outlined text-[14px]">
                        lock
                      </span>
                      Tus certificados se transmiten al vuelo y NUNCA se
                      almacenan en nuestra BDD
                    </p>
                    {editingIssuer && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 font-medium mt-2">
                        Carga el .cer, el .key y la contraseña solo si el CSD
                        venció o fue renovado. Si los dejas vacíos, únicamente se
                        actualizan los datos fiscales.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Botón Certificado */}
                    <div
                      onClick={() => cerInputRef.current?.click()}
                      className={`relative cursor-pointer border-2 border-dashed rounded-xl p-4 flex items-center gap-4 transition-all
                        ${
                          fileErrors.cer
                            ? "border-rose-300 dark:border-rose-600 bg-rose-50 dark:bg-rose-900/20"
                            : files.cer
                            ? "border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20"
                            : "border-slate-300 dark:border-slate-600 hover:border-[#003f87] dark:hover:border-blue-500 bg-white dark:bg-slate-800"
                        }`}
                    >
                      <input
                        type="file"
                        accept=".cer,.CER"
                        ref={cerInputRef}
                        onChange={(e) => handleFileChange(e, "cer")}
                        onClick={(e) => e.stopPropagation()}
                        className="hidden"
                      />
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          fileErrors.cer
                            ? "bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400"
                            : files.cer
                            ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400"
                            : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <span className="material-icons-outlined">
                          {fileErrors.cer ? "error" : files.cer ? "check_circle" : "upload_file"}
                        </span>
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                          Certificado .CER
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {files.cer?.name || "Seleccione un archivo"}
                        </p>
                        {fileErrors.cer && (
                          <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold mt-1">
                            {fileErrors.cer}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Botón Llave */}
                    <div
                      onClick={() => keyInputRef.current?.click()}
                      className={`relative cursor-pointer border-2 border-dashed rounded-xl p-4 flex items-center gap-4 transition-all
                        ${
                          fileErrors.key
                            ? "border-rose-300 dark:border-rose-600 bg-rose-50 dark:bg-rose-900/20"
                            : files.key
                            ? "border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20"
                            : "border-slate-300 dark:border-slate-600 hover:border-[#003f87] dark:hover:border-blue-500 bg-white dark:bg-slate-800"
                        }`}
                    >
                      <input
                        type="file"
                        accept=".key,.KEY"
                        ref={keyInputRef}
                        onChange={(e) => handleFileChange(e, "key")}
                        onClick={(e) => e.stopPropagation()}
                        className="hidden"
                      />
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          fileErrors.key
                            ? "bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400"
                            : files.key
                            ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400"
                            : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <span className="material-icons-outlined">
                          {fileErrors.key ? "error" : files.key ? "check_circle" : "key"}
                        </span>
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                          Llave Privada .KEY
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {files.key?.name || "Seleccione un archivo"}
                        </p>
                        {fileErrors.key && (
                          <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold mt-1">
                            {fileErrors.key}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-2">
                      Contraseña del CSD
                    </label>
                    <input
                      type="password"
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      required={!editingIssuer}
                      placeholder={
                        editingIssuer
                          ? "Solo si vas a renovar el CSD"
                          : "••••••••••••••"
                      }
                      className="w-full px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-xl focus:border-[#003f87] dark:focus:border-blue-500 focus:ring-4 focus:ring-[#d7e2ff] dark:focus:ring-blue-900/30 transition-all outline-none font-medium text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500"
                    />
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-8 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-700 pt-6">
                <button
                  type="button"
                  onClick={closeIssuerModal}
                  disabled={isSubmitting}
                  className="px-6 py-3 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-semibold rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-3 bg-gradient-to-b from-[#003f87] to-[#0056b3] hover:from-[#004b9e] hover:to-[#0060c5] text-white font-semibold rounded-xl shadow-sm transition-all duration-300 flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <span className="material-icons-outlined animate-spin text-[20px]">
                        sync
                      </span>
                      {editingIssuer && !hasPendingCsdFiles
                        ? "Guardando..."
                        : editingIssuer
                          ? "Actualizando..."
                          : "Validando..."}
                    </>
                  ) : (
                    <>
                      <span className="material-icons-outlined text-[20px]">
                        {editingIssuer ? "save" : "verified_user"}
                      </span>
                      {editingIssuer
                        ? hasPendingCsdFiles
                          ? "Actualizar CSD"
                          : "Guardar Cambios"
                        : "Guardar y Validar CSD"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showPortalModal && selectedIssuer && (
        <BillingPortalModal
          issuer={selectedIssuer}
          onClose={() => {
            setShowPortalModal(false);
            setSelectedIssuer(null);
          }}
          onSave={() => fetchIssuers()}
        />
      )}
    </div>
  );
}
