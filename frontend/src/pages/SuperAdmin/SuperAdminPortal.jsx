import React, { useState, useEffect } from "react";
import { supabase } from "../../supabase";
import "./SuperAdminPortal.css";
import logo from "../../assets/logo.png";

export const SuperAdminPortal = () => {
  const [session, setSession] = useState(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // Navigation state
  const [activeTab, setActiveTab] = useState("licenses"); // licenses, admins, preferences

  // Dashboard / Licenses state
  const [licenses, setLicenses] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newClientCode, setNewClientCode] = useState("");
  const [newClientDuration, setNewClientDuration] = useState("30");
  const [newClientLicenseType, setNewClientLicenseType] = useState("monocaja");
  const [newClientMaxRegisters, setNewClientMaxRegisters] = useState(1);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [deletingLicenseId, setDeletingLicenseId] = useState(null);

  // Edit License state
  const [showEditLicenseModal, setShowEditLicenseModal] = useState(false);
  const [editingLicense, setEditingLicense] = useState(null);
  const [editLicenseType, setEditLicenseType] = useState("monocaja");
  const [editLicenseMaxRegisters, setEditLicenseMaxRegisters] = useState(1);
  const [updatingLicense, setUpdatingLicense] = useState(false);
  const [editLicenseError, setEditLicenseError] = useState("");

  // Billing folios state
  const [newClientAllocatedFolios, setNewClientAllocatedFolios] = useState("");
  const [editClientAllocatedFolios, setEditClientAllocatedFolios] = useState("");
  const [unlockManualFolios, setUnlockManualFolios] = useState(false);

  // Recharge folios modal state
  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [rechargeLicense, setRechargeLicense] = useState(null);
  const [rechargeAmount, setRechargeAmount] = useState("");
  const [rechargeNotes, setRechargeNotes] = useState("");
  const [recharging, setRecharging] = useState(false);
  const [rechargeError, setRechargeError] = useState("");
  const [rechargeHistory, setRechargeHistory] = useState([]);
  const [loadingRechargeHistory, setLoadingRechargeHistory] = useState(false);

  const formatNumber = (value) => Number(value ?? 0).toLocaleString("es-MX");

  // Administrators state
  const [admins, setAdmins] = useState([]);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminActionError, setAdminActionError] = useState("");
  const [deletingAdminId, setDeletingAdminId] = useState(null);

  // Preferences state
  const [newMasterPassword, setNewMasterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [pwsError, setPwsError] = useState("");
  const [pwsSuccess, setPwsSuccess] = useState("");

  useEffect(() => {
    checkSession();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) verifySuperAdmin();
    });
    return () => subscription.unsubscribe();
  }, []);

  const checkSession = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    setSession(session);
    if (session) {
      await verifySuperAdmin();
    } else {
      setLoading(false);
    }
  };

  const verifySuperAdmin = async () => {
    try {
      const { data, error } = await supabase.rpc("is_super_admin");
      if (error) throw error;
      if (data) {
        setIsSuperAdmin(true);
        loadLicenses();
        loadAdmins();
      } else {
        setIsSuperAdmin(false);
      }
    } catch (error) {
      console.error("Error verifying super admin:", error);
      setIsSuperAdmin(false);
    } finally {
      setLoading(false);
    }
  };

  const loadLicenses = async () => {
    try {
      const { data, error } = await supabase
        .from("invitation_codes")
        .select(
          `
          id, code, expires_at, created_at, used_by, license_type, max_registers, allocated_folios, consumed_folios,
          profiles (store_name, full_name)
        `,
        )
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching licenses:", error);
        return;
      }
      setLicenses(data || []);
    } catch (error) {
      console.error("Error in loadLicenses:", error);
    }
  };

  const loadAdmins = async () => {
    try {
      const { data, error } = await supabase
        .from("super_admins")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setAdmins(data || []);
    } catch (error) {
      console.error("Error loading admins:", error);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    } catch (err) {
      setLoginError(
        err.message === "Invalid login credentials"
          ? "Credenciales incorrectas"
          : err.message,
      );
      setLoading(false);
    }
  };

  const handleCreateClient = async (e) => {
    e.preventDefault();
    setCreating(true);
    setActionError("");
    try {
      if (!newClientCode) throw new Error("Ingrese un nombre para el código");
      const duration = parseInt(newClientDuration);
      
      let maxRegisters = 1;
      if (newClientLicenseType === "monocaja") {
        maxRegisters = 1;
      } else if (newClientLicenseType === "multicajas") {
        maxRegisters = 999;
      } else if (newClientLicenseType === "personalizado") {
        maxRegisters = parseInt(newClientMaxRegisters) || 1;
        if (maxRegisters < 1) throw new Error("El número de cajas debe ser al menos 1");
      }

      const foliosLimit = newClientAllocatedFolios.trim() !== "" ? parseInt(newClientAllocatedFolios) : null;

      const { error } = await supabase.from("invitation_codes").insert([
        {
          code: newClientCode.toUpperCase(),
          expires_at: new Date(
            Date.now() + duration * 24 * 60 * 60 * 1000,
          ).toISOString(),
          license_type: newClientLicenseType,
          max_registers: maxRegisters,
          allocated_folios: foliosLimit,
          consumed_folios: 0
        },
      ]);

      if (error) throw error;
      setShowCreateModal(false);
      setNewClientCode("");
      setNewClientAllocatedFolios("");
      loadLicenses();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEditLicense = (lic) => {
    setEditingLicense(lic);
    const maxRegs = lic.max_registers || 1;
    if (maxRegs === 1) {
      setEditLicenseType("monocaja");
      setEditLicenseMaxRegisters(1);
    } else if (maxRegs === 999) {
      setEditLicenseType("multicajas");
      setEditLicenseMaxRegisters(999);
    } else {
      setEditLicenseType("personalizado");
      setEditLicenseMaxRegisters(maxRegs);
    }
    setEditClientAllocatedFolios(lic.allocated_folios !== null ? String(lic.allocated_folios) : "");
    setUnlockManualFolios(false);
    setEditLicenseError("");
    setShowEditLicenseModal(true);
  };

  const handleOpenRechargeModal = async (lic) => {
    setRechargeLicense(lic);
    setRechargeAmount("");
    setRechargeNotes("");
    setRechargeError("");
    setRechargeHistory([]);
    setShowRechargeModal(true);
    setLoadingRechargeHistory(true);

    try {
      const { data, error } = await supabase
        .from("folio_recharges")
        .select("id, previous_allocated, added_folios, new_allocated, consumed_at_recharge, remaining_after, notes, created_by, created_at")
        .eq("invitation_code_id", lic.id)
        .order("created_at", { ascending: false })
        .limit(10);

      if (error) throw error;
      setRechargeHistory(data || []);
    } catch (err) {
      console.error("Error loading folio recharge history:", err);
      setRechargeError("No se pudo cargar el historial de recargas: " + err.message);
    } finally {
      setLoadingRechargeHistory(false);
    }
  };

  const handleAddFolios = async (e) => {
    e.preventDefault();
    if (!rechargeLicense) return;

    const amount = parseInt(rechargeAmount, 10);
    if (!Number.isInteger(amount) || amount <= 0) {
      setRechargeError("Ingresa una cantidad válida mayor a 0.");
      return;
    }

    setRecharging(true);
    setRechargeError("");
    try {
      const { data, error } = await supabase.rpc("admin_add_folios", {
        p_invitation_id: rechargeLicense.id,
        p_amount: amount,
        p_notes: rechargeNotes.trim() || null,
      });

      if (error) throw error;

      setShowRechargeModal(false);
      setRechargeLicense(null);
      setRechargeAmount("");
      setRechargeNotes("");
      await loadLicenses();

      const prevText =
        data?.previous_allocated !== null && data?.previous_allocated !== undefined
          ? formatNumber(data.previous_allocated)
          : "Ilimitado";

      alert(
        `Recarga aplicada correctamente.\n\n` +
          `Asignados anteriores: ${prevText}\n` +
          `Folios sumados: +${formatNumber(data?.added_folios)}\n` +
          `Nuevo total asignado: ${formatNumber(data?.new_allocated)}\n` +
          `Consumidos: ${formatNumber(data?.consumed_folios)}\n` +
          `Restantes disponibles: ${formatNumber(data?.remaining_folios)}`
      );
    } catch (err) {
      setRechargeError(err.message);
    } finally {
      setRecharging(false);
    }
  };

  const handleUpdateLicense = async (e) => {
    e.preventDefault();
    setUpdatingLicense(true);
    setEditLicenseError("");

    try {
      let maxRegisters = 1;
      if (editLicenseType === "monocaja") {
        maxRegisters = 1;
      } else if (editLicenseType === "multicajas") {
        maxRegisters = 999;
      } else if (editLicenseType === "personalizado") {
        maxRegisters = parseInt(editLicenseMaxRegisters) || 1;
        if (maxRegisters < 1) throw new Error("El número de cajas debe ser al menos 1");
      }
      const updatePayload = {
        license_type: editLicenseType,
        max_registers: maxRegisters,
      };

      if (unlockManualFolios) {
        const trimmedFolios = editClientAllocatedFolios.trim();
        const foliosLimit = trimmedFolios !== "" ? parseInt(trimmedFolios, 10) : null;
        if (foliosLimit !== null && (!Number.isInteger(foliosLimit) || foliosLimit < 0)) {
          throw new Error("El límite manual de folios debe ser un número entero mayor o igual a 0 (o vacío para ilimitado).");
        }
        updatePayload.allocated_folios = foliosLimit;
      }

      // 1. Actualizar el código de invitación
      const { error: codeError } = await supabase
        .from("invitation_codes")
        .update(updatePayload)
        .eq("id", editingLicense.id);

      if (codeError) throw codeError;
      // 2. Si el código ya fue usado por un cliente, también actualizar su perfil!
      if (editingLicense.used_by) {
        const { error: profileError } = await supabase.rpc(
          "admin_update_license",
          {
            p_profile_id: editingLicense.used_by,
            p_license_type: editLicenseType,
            p_max_registers: maxRegisters,
          }
        );

        if (profileError) throw profileError;
      }

      setShowEditLicenseModal(false);
      setEditingLicense(null);
      loadLicenses(); // Refrescar la tabla
      alert("Licencia actualizada correctamente.");
    } catch (err) {
      setEditLicenseError(err.message);
    } finally {
      setUpdatingLicense(false);
    }
  };

  const handleReactivate = async (id, currentExpiresAt) => {
    const isExpired = new Date(currentExpiresAt) < new Date();
    const baseDate = isExpired ? new Date() : new Date(currentExpiresAt);
    baseDate.setDate(baseDate.getDate() + 30);

    try {
      const { error } = await supabase
        .from("invitation_codes")
        .update({ expires_at: baseDate.toISOString() })
        .eq("id", id);

      if (error) throw error;
      loadLicenses();
    } catch (err) {
      alert("Error al reactivar: " + err.message);
    }
  };

  const handleDeleteLicense = async (lic) => {
    const label = lic.profiles?.store_name
      ? `${lic.profiles.store_name} (${lic.code})`
      : lic.code;

    if (lic.used_by) {
      const foliosNote =
        Number(lic.consumed_folios ?? 0) > 0
          ? `\nATENCIÓN: Tiene ${formatNumber(lic.consumed_folios)} folios consumidos registrados.`
          : "";
      const typed = window.prompt(
        `Vas a eliminar la licencia del cliente "${label}" del directorio SuperAdmin.\n` +
          `Esto elimina el código de licencia y su historial de recargas de folios (sus ventas, facturas y perfil histórico NO se borran).` +
          `${foliosNote}\n\n` +
          `Para confirmar, escribe exactamente el código: ${lic.code}`
      );
      if (typed === null) return;
      if (typed.trim().toUpperCase() !== lic.code.toUpperCase()) {
        alert("Confirmación cancelada: el código no coincide.");
        return;
      }
    } else {
      const confirmed = window.confirm(
        `¿Eliminar el código sin registrar "${lic.code}" del directorio SuperAdmin?`
      );
      if (!confirmed) return;
    }

    setDeletingLicenseId(lic.id);
    try {
      const { error } = await supabase.rpc("admin_delete_invitation_code", {
        p_invitation_id: lic.id,
      });

      if (error) throw error;
      await loadLicenses();
      alert(`Cliente / licencia "${lic.code}" eliminado correctamente del directorio.`);
    } catch (err) {
      alert("Error al eliminar licencia: " + err.message);
    } finally {
      setDeletingLicenseId(null);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setCreatingAdmin(true);
    setAdminActionError("");
    try {
      if (newAdminPassword.length < 6)
        throw new Error("La contraseña debe tener al menos 6 caracteres");

      // 1. Add to super_admins table FIRST (while current admin has permission)
      const { error: dbError } = await supabase
        .from("super_admins")
        .insert([{ email: newAdminEmail }]);

      if (dbError) throw dbError;

      // 2. SignUp the new admin
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: newAdminEmail,
        password: newAdminPassword,
      });

      if (authError) {
        // Rollback DB entry if Auth fails
        await supabase.from("super_admins").delete().eq("email", newAdminEmail);
        throw authError;
      }

      setShowAdminModal(false);
      setNewAdminEmail("");
      setNewAdminPassword("");
      loadAdmins();
      alert("Administrador creado exitosamente.");
    } catch (err) {
      setAdminActionError(err.message);
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleDeleteAdmin = async (adm) => {
    const currentEmail = session?.user?.email?.toLowerCase() || "";
    if (adm.email?.toLowerCase() === currentEmail) {
      alert("No puedes eliminar tu propia cuenta de administrador.");
      return;
    }

    const confirmed = window.confirm(
      `¿Eliminar al administrador "${adm.email}"?\n\nPerderá el acceso al Portal SuperAdmin de inmediato.`
    );
    if (!confirmed) return;

    setDeletingAdminId(adm.id);
    try {
      const { error } = await supabase.rpc("admin_remove_super_admin", {
        p_admin_id: adm.id,
      });

      if (error) throw error;
      await loadAdmins();
      alert(`Administrador ${adm.email} eliminado correctamente.`);
    } catch (err) {
      alert("Error al eliminar administrador: " + err.message);
    } finally {
      setDeletingAdminId(null);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setPwsError("");
    setPwsSuccess("");

    if (newMasterPassword !== confirmPassword) {
      setPwsError("Las contraseñas no coinciden");
      return;
    }

    if (newMasterPassword.length < 6) {
      setPwsError("La contraseña debe tener al menos 6 caracteres");
      return;
    }

    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newMasterPassword,
      });
      if (error) throw error;
      setPwsSuccess("Contraseña actualizada correctamente.");
      setNewMasterPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwsError(err.message);
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsSuperAdmin(false);
  };

  if (loading) {
    return (
      <div className="superadmin-loading">
        Verificando acceso de seguridad...
      </div>
    );
  }

  // --- LOGIN SCREEN ---
  if (!session || !isSuperAdmin) {
    return (
      <div className="superadmin-login-container">
        <div className="superadmin-bg-elements"></div>
        <div className="superadmin-login-card glass-panel">
          <div className="superadmin-logo-wrapper">
            <img src={logo} alt="Nexum POS" className="superadmin-logo" />
          </div>
          <h1 className="superadmin-title">Portal SuperAdmin</h1>
          <p className="superadmin-subtitle">
            Acceso restringido de alta seguridad
          </p>

          <form onSubmit={handleLogin} className="superadmin-form">
            <div className="input-group">
              <label>Correo Electrónico</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="superadmin@ejemplo.com"
              />
            </div>
            <div className="input-group">
              <label>Contraseña Maestra</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
              />
            </div>
            {loginError && <div className="superadmin-error">{loginError}</div>}

            <button
              type="submit"
              className="superadmin-btn primary-gold"
              disabled={loading}
            >
              <span className="btn-glow"></span>
              {loading ? "Verificando..." : "Acceder al Portal"}
            </button>
          </form>

          {session && !isSuperAdmin && (
            <div className="superadmin-warning mt-4 text-center">
              <p>Tu cuenta actual no tiene privilegios de SuperAdmin.</p>
              <button onClick={handleLogout} className="superadmin-logot-link">
                Cerrar sesión actual
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="superadmin-dashboard-container">
      {/* Sidebar Navigation */}
      <aside className="superadmin-sidebar">
        <div className="sidebar-logo">
          <img src={logo} alt="Nexum" />
          <span>SuperAdmin</span>
        </div>
        <nav className="sidebar-nav">
          <button
            className={`nav-item ${activeTab === "licenses" ? "active" : ""}`}
            onClick={() => setActiveTab("licenses")}
          >
            <i className="la la-server"></i> Gestión de Licencias
          </button>
          <button
            className={`nav-item ${activeTab === "admins" ? "active" : ""}`}
            onClick={() => setActiveTab("admins")}
          >
            <i className="la la-user-shield"></i> Administradores
          </button>
          <button
            className={`nav-item ${
              activeTab === "preferences" ? "active" : ""
            }`}
            onClick={() => setActiveTab("preferences")}
          >
            <i className="la la-cog"></i> Preferencias
          </button>
          <div className="sidebar-spacer"></div>
          <button className="nav-item logout-nav" onClick={handleLogout}>
            <i className="la la-sign-out"></i> Cerrar Sesión
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="superadmin-main">
        {activeTab === "licenses" && (
          <>
            <header className="superadmin-header">
              <h2>Gestión de Licencias</h2>
              <button
                className="superadmin-btn default-blue"
                onClick={() => setShowCreateModal(true)}
              >
                <i className="la la-plus"></i> Nuevo Cliente
              </button>
            </header>

            {/* Metrics */}
            <div className="superadmin-metrics">
              <div className="metric-card glass-panel">
                <div className="metric-icon gold">
                  <i className="la la-users"></i>
                </div>
                <div className="metric-data">
                  <h3>{licenses.length}</h3>
                  <span>Total de Clientes</span>
                </div>
              </div>
              <div className="metric-card glass-panel">
                <div className="metric-icon blue">
                  <i className="la la-check-circle"></i>
                </div>
                <div className="metric-data">
                  <h3>
                    {
                      licenses.filter(
                        (l) => new Date(l.expires_at) > new Date(),
                      ).length
                    }
                  </h3>
                  <span>Licencias Activas</span>
                </div>
              </div>
              <div className="metric-card glass-panel error">
                <div className="metric-icon red">
                  <i className="la la-times-circle"></i>
                </div>
                <div className="metric-data">
                  <h3 className="text-red">
                    {
                      licenses.filter(
                        (l) => new Date(l.expires_at) <= new Date(),
                      ).length
                    }
                  </h3>
                  <span>Licencias Vencidas</span>
                </div>
              </div>
            </div>

            {/* Data Table */}
            <div className="superadmin-table-container glass-panel">
              <div className="table-header">
                <h3>Directorio de Licencias</h3>
              </div>
              <div className="table-wrapper">
                <table className="super-table">
                  <thead>
                    <tr>
                      <th>Código de Cliente</th>
                      <th>Tienda / Dueño</th>
                      <th>Fecha de Expiración</th>
                      <th>Licencia</th>
                      <th>Folios (Cons./Asig.)</th>
                      <th>Restantes</th>
                      <th>Estado</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {licenses.map((lic) => {
                      const isExpired = new Date(lic.expires_at) < new Date();
                      return (
                        <tr
                          key={lic.id}
                          className={isExpired ? "row-expired" : ""}
                        >
                          <td className="code-cell">{lic.code}</td>
                          <td>
                            {lic.profiles ? (
                              <>
                                <strong>{lic.profiles.store_name}</strong>
                                <br />
                                <span className="text-sm sub-text">
                                  {lic.profiles.full_name}
                                </span>
                              </>
                            ) : (
                              <span className="sub-text italic">
                                Sin registrar aún
                              </span>
                            )}
                          </td>
                          <td>
                            {new Date(lic.expires_at).toLocaleDateString()}
                            {isExpired && (
                              <span className="expired-badge ml-2">
                                Vencida
                              </span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                lic.max_registers === 1
                                  ? "badge-blue"
                                  : lic.max_registers === 999
                                  ? "badge-gold"
                                  : "badge-purple"
                              }`}
                            >
                              {lic.max_registers === 1
                                ? "Monocaja"
                                : lic.max_registers === 999
                                ? "Multicajas"
                                : `Personalizado (${lic.max_registers} Cajas)`}
                            </span>
                          </td>
                          <td>
                            {lic.used_by ? (
                              <span style={{ fontSize: "13px", fontWeight: "600" }}>
                                {formatNumber(lic.consumed_folios)} / {lic.allocated_folios !== null ? formatNumber(lic.allocated_folios) : "∞"}
                              </span>
                            ) : (
                              <span className="sub-text italic">—</span>
                            )}
                          </td>
                          <td>
                            {lic.used_by ? (
                              lic.allocated_folios !== null ? (
                                <span
                                  style={{
                                    fontSize: "13px",
                                    fontWeight: "700",
                                    color:
                                      lic.allocated_folios - lic.consumed_folios <= 0
                                        ? "#dc2626"
                                        : lic.allocated_folios - lic.consumed_folios <= 100
                                        ? "#d97706"
                                        : "#059669",
                                  }}
                                >
                                  {formatNumber(lic.allocated_folios - lic.consumed_folios)}
                                </span>
                              ) : (
                                <span style={{ fontSize: "13px", fontWeight: "600" }}>∞</span>
                              )
                            ) : (
                              <span className="sub-text italic">—</span>
                            )}
                          </td>
                          <td>
                            <div
                              className={`status-indicator ${
                                isExpired ? "inactive" : "active"
                              }`}
                            ></div>
                            {isExpired ? "Inactiva" : "Activa"}
                          </td>
                          <td>
                            <div
                              style={{
                                display: "flex",
                                gap: "8px",
                                alignItems: "center",
                              }}
                            >
                              <button
                                className={`reactivate-btn ${
                                  isExpired ? "gold-pulse" : "outline"
                                }`}
                                onClick={() =>
                                  handleReactivate(lic.id, lic.expires_at)
                                }
                              >
                                <i className="la la-sync"></i>{" "}
                                {isExpired
                                  ? "Reactivar (30d)"
                                  : "Extender (30d)"}
                              </button>
                              {lic.used_by && (
                                <button
                                  className="reactivate-btn outline"
                                  title="Recargar Folios de Facturación"
                                  onClick={() => handleOpenRechargeModal(lic)}
                                  style={{ padding: "8px 10px" }}
                                >
                                  <i className="la la-plus-circle"></i> Folios
                                </button>
                              )}
                              <button
                                className="reactivate-btn outline"
                                title="Cambiar Licencia"
                                onClick={() => handleOpenEditLicense(lic)}
                                style={{ padding: "8px" }}
                              >
                                <i className="la la-edit"></i>
                              </button>
                              <button
                                className="reactivate-btn outline"
                                title="Eliminar Cliente / Licencia"
                                disabled={deletingLicenseId === lic.id}
                                onClick={() => handleDeleteLicense(lic)}
                                style={{
                                  padding: "8px",
                                  color: "#ef4444",
                                  borderColor: "rgba(239, 68, 68, 0.45)",
                                }}
                              >
                                <i className="la la-trash"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {activeTab === "admins" && (
          <>
            <header className="superadmin-header">
              <h2>Administradores del Portal</h2>
              <button
                className="superadmin-btn default-blue"
                onClick={() => setShowAdminModal(true)}
              >
                <i className="la la-user-plus"></i> Invitar Administrador
              </button>
            </header>

            <div className="superadmin-table-container glass-panel">
              <div className="table-wrapper">
                <table className="super-table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Fecha de Alta</th>
                      <th>Estado</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {admins.map((adm) => {
                      const isSelf =
                        adm.email?.toLowerCase() ===
                        session?.user?.email?.toLowerCase();
                      const isDeleting = deletingAdminId === adm.id;
                      return (
                        <tr key={adm.id}>
                          <td>{adm.email}</td>
                          <td>{new Date(adm.created_at).toLocaleDateString()}</td>
                          <td>
                            <div className="status-indicator active"></div>
                            Autorizado
                          </td>
                          <td>
                            {isSelf ? (
                              <span className="sub-text italic" style={{ fontSize: "12px" }}>
                                Sesión actual
                              </span>
                            ) : (
                              <button
                                className="reactivate-btn outline"
                                title="Eliminar Administrador"
                                disabled={isDeleting}
                                onClick={() => handleDeleteAdmin(adm)}
                                style={{
                                  padding: "6px 10px",
                                  color: "#ef4444",
                                  borderColor: "rgba(239, 68, 68, 0.45)",
                                }}
                              >
                                <i className="la la-trash"></i>{" "}
                                {isDeleting ? "Eliminando..." : "Eliminar"}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {activeTab === "preferences" && (
          <div className="preferences-view">
            <header className="superadmin-header">
              <h2>Preferencias de Cuenta</h2>
            </header>

            <div className="preferences-grid">
              <div className="preferences-card glass-panel">
                <h3>Seguridad de la Cuenta</h3>
                <p className="sub-text">
                  Actualiza tu contraseña maestra para acceder al portal.
                </p>

                <form onSubmit={handleUpdatePassword} className="mt-6">
                  <div className="input-group">
                    <label>Nueva Contraseña</label>
                    <input
                      type="password"
                      value={newMasterPassword}
                      onChange={(e) => setNewMasterPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      required
                    />
                  </div>
                  <div className="input-group">
                    <label>Confirmar Contraseña</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita la contraseña"
                      required
                    />
                  </div>

                  {pwsError && (
                    <div className="superadmin-error">{pwsError}</div>
                  )}
                  {pwsSuccess && (
                    <div className="superadmin-success">{pwsSuccess}</div>
                  )}

                  <button
                    type="submit"
                    className="superadmin-btn primary-gold"
                    disabled={updatingPassword}
                  >
                    {updatingPassword
                      ? "Guardando..."
                      : "Actualizar Contraseña"}
                  </button>
                </form>
              </div>

              <div className="preferences-card glass-panel info-card">
                <h3>Información de Sesión</h3>
                <div className="session-info-item">
                  <label>Email Actual:</label>
                  <span>{session?.user?.email}</span>
                </div>
                <div className="session-info-item">
                  <label>Rol:</label>
                  <span className="badge-gold">Super Administrador</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* License Modal */}
      {showCreateModal && (
        <div className="superadmin-modal-overlay">
          <div className="superadmin-modal glass-panel">
            <h3>Generar Nuevo Acceso</h3>
            <p className="sub-text">
              Crea un código de invitación para un cliente nuevo.
            </p>
            <form onSubmit={handleCreateClient}>
              <div className="input-group mt-4">
                <label>Código (Ej. CLIENTEX-2026)</label>
                <input
                  type="text"
                  value={newClientCode}
                  onChange={(e) =>
                    setNewClientCode(
                      e.target.value.toUpperCase().replace(/\s/g, "-"),
                    )
                  }
                  required
                />
              </div>
              <div className="input-group">
                <label>Duración</label>
                <select
                  value={newClientDuration}
                  onChange={(e) => setNewClientDuration(e.target.value)}
                >
                  <option value="30">1 Mes</option>
                  <option value="90">3 Meses</option>
                  <option value="180">6 Meses</option>
                  <option value="365">1 Año</option>
                </select>
              </div>
              <div className="input-group">
                <label>Tipo de Licencia</label>
                <select
                  value={newClientLicenseType}
                  onChange={(e) => setNewClientLicenseType(e.target.value)}
                >
                  <option value="monocaja">Monocaja (1 Caja)</option>
                  <option value="multicajas">Multicajas (Ilimitado)</option>
                  <option value="personalizado">Personalizado (Elegir cantidad)</option>
                </select>
              </div>
              {newClientLicenseType === "personalizado" && (
                <div className="input-group mt-2">
                  <label>Número de Cajas</label>
                  <input
                    type="number"
                    min="1"
                    value={newClientMaxRegisters}
                    onChange={(e) => setNewClientMaxRegisters(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="input-group">
                <label>Límite de Folios de Facturación (Dejar vacío para Ilimitado)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Ej. 100"
                  value={newClientAllocatedFolios}
                  onChange={(e) => setNewClientAllocatedFolios(e.target.value)}
                />
              </div>
              {actionError && (
                <div className="superadmin-error">{actionError}</div>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="superadmin-btn outline"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="superadmin-btn primary-gold"
                  disabled={creating}
                >
                  {creating ? "Generando..." : "Generar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Modal */}
      {showAdminModal && (
        <div className="superadmin-modal-overlay">
          <div className="superadmin-modal glass-panel">
            <h3>Invitar Administrador</h3>
            <p className="sub-text">
              Crea una cuenta de acceso al portal sin registrar tienda.
            </p>
            <form onSubmit={handleCreateAdmin}>
              <div className="input-group mt-4">
                <label>Email del Nuevo Admin</label>
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  required
                />
              </div>
              <div className="input-group">
                <label>Contraseña Temporal</label>
                <input
                  type="password"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  required
                />
              </div>
              {adminActionError && (
                <div className="superadmin-error">{adminActionError}</div>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="superadmin-btn outline"
                  onClick={() => setShowAdminModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="superadmin-btn primary-gold"
                  disabled={creatingAdmin}
                >
                  {creatingAdmin ? "Creando..." : "Crear Admin"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit License Modal */}
      {showEditLicenseModal && editingLicense && (
        <div className="superadmin-modal-overlay">
          <div className="superadmin-modal glass-panel">
            <h3>Cambiar Tipo de Licencia</h3>
            <p className="sub-text">
              Actualiza la licencia para:{" "}
              <strong>
                {editingLicense.profiles?.store_name || editingLicense.code}
              </strong>
              .
            </p>
            <form onSubmit={handleUpdateLicense}>
              <div className="input-group mt-4">
                <label>Tipo de Licencia</label>
                <select
                  value={editLicenseType}
                  onChange={(e) => setEditLicenseType(e.target.value)}
                >
                  <option value="monocaja">Monocaja (1 Caja)</option>
                  <option value="multicajas">Multicajas (Ilimitado)</option>
                  <option value="personalizado">Personalizado (Elegir cantidad)</option>
                </select>
              </div>
              {editLicenseType === "personalizado" && (
                <div className="input-group mt-2">
                  <label>Número de Cajas</label>
                  <input
                    type="number"
                    min="1"
                    value={editLicenseMaxRegisters}
                    onChange={(e) => setEditLicenseMaxRegisters(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="input-group mt-4">
                <label>Límite Histórico de Folios (Ajuste Avanzado)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Ej. 100 (vacío = Ilimitado)"
                  value={editClientAllocatedFolios}
                  onChange={(e) => setEditClientAllocatedFolios(e.target.value)}
                  disabled={!unlockManualFolios}
                  style={{
                    opacity: unlockManualFolios ? 1 : 0.65,
                    cursor: unlockManualFolios ? "text" : "not-allowed",
                  }}
                />
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginTop: "8px",
                    fontSize: "12px",
                    fontWeight: "500",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={unlockManualFolios}
                    onChange={(e) => setUnlockManualFolios(e.target.checked)}
                    style={{ width: "auto" }}
                  />
                  Desbloquear ajuste manual (sobrescribe el total histórico)
                </label>
                <div
                  style={{
                    backgroundColor: unlockManualFolios ? "#fef2f2" : "#fffbeb",
                    color: unlockManualFolios ? "#991b1b" : "#92400e",
                    border: `1px solid ${unlockManualFolios ? "#fecaca" : "#fde68a"}`,
                    padding: "10px 12px",
                    borderRadius: "8px",
                    marginTop: "8px",
                    fontSize: "12px",
                    lineHeight: 1.45,
                  }}
                >
                  {unlockManualFolios ? (
                    <>
                      <strong>Advertencia:</strong> Este campo <strong>sobrescribe</strong>{" "}
                      el límite histórico acumulado (consumidos actuales:{" "}
                      <strong>{formatNumber(editingLicense.consumed_folios)}</strong>). Para
                      sumar folios nuevos comprados, usa el botón <strong>+ Folios</strong> en
                      la tabla principal.
                    </>
                  ) : (
                    <>
                      Campo bloqueado para evitar sobrescribir el historial. Para agregar un
                      paquete nuevo de folios, usa el botón <strong>+ Folios</strong> en la
                      tabla.
                    </>
                  )}
                </div>
              </div>

              <div
                className="setup-info"
                style={{
                  backgroundColor: "#ebf5ff",
                  color: "#1e40af",
                  border: "1px solid #bfdbfe",
                  padding: "16px",
                  borderRadius: "10px",
                  marginTop: "16px",
                  fontSize: "13px",
                  display: "flex",
                  gap: "10px",
                  alignItems: "flex-start",
                  boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                }}
              >
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: "20px", color: "#3b82f6" }}
                >
                  info
                </span>
                <p style={{ margin: 0, lineHeight: 1.5 }}>
                  Este cambio es <strong>inmediato</strong>. Al guardar, se
                  actualizarán los límites de cajas para el comercio,
                  permitiéndoles o restringiéndoles nuevas terminales sin cerrar
                  sesión.
                </p>
              </div>

              {editLicenseError && (
                <div className="superadmin-error">{editLicenseError}</div>
              )}
              <div className="modal-actions mt-4">
                <button
                  type="button"
                  className="superadmin-btn outline"
                  onClick={() => setShowEditLicenseModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="superadmin-btn primary-gold"
                  disabled={updatingLicense}
                >
                  {updatingLicense ? "Guardando..." : "Guardar Cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Recharge Folios Modal */}
      {showRechargeModal && rechargeLicense && (() => {
        const consumed = Number(rechargeLicense.consumed_folios ?? 0);
        const allocated = rechargeLicense.allocated_folios;
        const currentRemaining = allocated !== null ? allocated - consumed : null;
        const parsedAdd = parseInt(rechargeAmount, 10);
        const validAdd = Number.isInteger(parsedAdd) && parsedAdd > 0 ? parsedAdd : 0;
        const baseAllocated = allocated !== null ? allocated : consumed;
        const previewNewAllocated = baseAllocated + validAdd;
        const previewRemaining = previewNewAllocated - consumed;

        return (
          <div className="superadmin-modal-overlay">
            <div className="superadmin-modal glass-panel" style={{ maxWidth: "560px" }}>
              <h3>Recargar Folios de Facturación</h3>
              <p className="sub-text">
                Suma un paquete nuevo para:{" "}
                <strong>{rechargeLicense.profiles?.store_name || rechargeLicense.code}</strong>
              </p>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "10px",
                  marginTop: "14px",
                  marginBottom: "14px",
                }}
              >
                <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
                  <div style={{ fontSize: "11px", opacity: 0.75 }}>Asignados</div>
                  <div style={{ fontSize: "16px", fontWeight: "700" }}>
                    {allocated !== null ? formatNumber(allocated) : "Ilimitado"}
                  </div>
                </div>
                <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
                  <div style={{ fontSize: "11px", opacity: 0.75 }}>Consumidos</div>
                  <div style={{ fontSize: "16px", fontWeight: "700" }}>{formatNumber(consumed)}</div>
                </div>
                <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
                  <div style={{ fontSize: "11px", opacity: 0.75 }}>Restantes</div>
                  <div
                    style={{
                      fontSize: "16px",
                      fontWeight: "700",
                      color: currentRemaining === null ? "inherit" : currentRemaining <= 0 ? "#ef4444" : "#10b981",
                    }}
                  >
                    {currentRemaining !== null ? formatNumber(currentRemaining) : "∞"}
                  </div>
                </div>
              </div>

              <form onSubmit={handleAddFolios}>
                <div className="input-group">
                  <label>Folios nuevos a sumar</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Ej. 5000"
                    value={rechargeAmount}
                    onChange={(e) => setRechargeAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="input-group">
                  <label>Nota / Referencia (opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. Paquete 5,000 folios - Transferencia"
                    value={rechargeNotes}
                    onChange={(e) => setRechargeNotes(e.target.value)}
                  />
                </div>

                {validAdd > 0 && (
                  <div
                    style={{
                      backgroundColor: "#ecfdf5",
                      color: "#065f46",
                      border: "1px solid #a7f3d0",
                      padding: "12px 14px",
                      borderRadius: "8px",
                      marginTop: "12px",
                      fontSize: "13px",
                      lineHeight: 1.5,
                    }}
                  >
                    <strong>Vista previa al guardar:</strong>
                    <br />
                    Nuevo total asignado:{" "}
                    <strong>{formatNumber(previewNewAllocated)}</strong> ({allocated !== null ? formatNumber(allocated) : `${formatNumber(consumed)} (base)`} + {formatNumber(validAdd)})
                    <br />
                    Folios restantes para facturar:{" "}
                    <strong>{formatNumber(previewRemaining)}</strong>
                  </div>
                )}

                {rechargeError && (
                  <div className="superadmin-error" style={{ marginTop: "12px" }}>
                    {rechargeError}
                  </div>
                )}

                <div className="modal-actions mt-4">
                  <button
                    type="button"
                    className="superadmin-btn outline"
                    onClick={() => setShowRechargeModal(false)}
                    disabled={recharging}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="superadmin-btn primary-gold"
                    disabled={recharging || validAdd <= 0}
                  >
                    {recharging ? "Recargando..." : "Sumar Folios"}
                  </button>
                </div>
              </form>

              <div style={{ marginTop: "18px", borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: "12px" }}>
                <div style={{ fontSize: "13px", fontWeight: "600", marginBottom: "8px" }}>
                  Historial reciente de recargas
                </div>
                {loadingRechargeHistory ? (
                  <p className="sub-text" style={{ fontSize: "12px" }}>Cargando historial...</p>
                ) : rechargeHistory.length === 0 ? (
                  <p className="sub-text" style={{ fontSize: "12px" }}>Sin recargas registradas todavía.</p>
                ) : (
                  <div style={{ maxHeight: "150px", overflowY: "auto", fontSize: "12px" }}>
                    {rechargeHistory.map((h) => (
                      <div
                        key={h.id}
                        style={{
                          padding: "8px 0",
                          borderBottom: "1px solid rgba(255,255,255,0.08)",
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <strong style={{ color: "#10b981" }}>+{formatNumber(h.added_folios)}</strong>{" "}
                          <span>
                            ({h.previous_allocated !== null ? formatNumber(h.previous_allocated) : "∞"} → {formatNumber(h.new_allocated)})
                          </span>
                          {h.notes && (
                            <div style={{ opacity: 0.75, marginTop: "2px" }}>{h.notes}</div>
                          )}
                        </div>
                        <div style={{ textAlign: "right", whiteSpace: "nowrap", opacity: 0.75 }}>
                          <div>{new Date(h.created_at).toLocaleDateString("es-MX")}</div>
                          <div>Rest: {formatNumber(h.remaining_after)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
