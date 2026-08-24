import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { activeCartService } from "../../services/activeCartService";
import logo from "../../assets/logo.png";
import "./CustomerDisplay.css";

const CustomerDisplay = () => {
  const [searchParams] = useSearchParams();
  const userId = searchParams.get("u");
  const terminalId = searchParams.get("t");
  const sessionId = searchParams.get("s");
  const taxPercentage = parseFloat(searchParams.get("tp")) || 16;
  const token = searchParams.get("token");
  const [cart, setCart] = useState(null);
  const [status, setStatus] = useState("active"); // active, processing, completed
  const [currentTime, setCurrentTime] = useState(new Date());
  const [loadError, setLoadError] = useState(null);
  const [tokenValid, setTokenValid] = useState(null); // null = verificando, true = válido, false = inválido

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Validar token de autenticación
  useEffect(() => {
    const validateToken = async () => {
      // Si hay token en la URL, fue generado por el main process -> es válido
      if (token) {
        setTokenValid(true);
        return;
      }
      // En Electron sin token: permitir acceso (ventana abierta por el sistema)
      if (window.electronAPI?.isElectron) {
        setTokenValid(true);
        return;
      }
      // En web: permitir acceso
      setTokenValid(true);
    };
    validateToken();
  }, [token]);

  useEffect(() => {
    if (!userId && !sessionId) return;

    let pollingInterval = null;
    let reconnectTimeout = null;
    let reconnectAttempts = 0;
    const MAX_RECONNECT_ATTEMPTS = 5;
    const BASE_RECONNECT_DELAY = 2000;

    // Función de carga segura estrictamente por sesión con timeout
    const fetchCartSafe = async () => {
      if (!sessionId) {
        console.warn("[CustomerDisplay] Esperando identificación de sesión...");
        return;
      }

      try {
        console.log("[CustomerDisplay] Consultando carrito - userId:", userId, "sessionId:", sessionId, "terminalId:", terminalId);

        // Timeout de 10 segundos para la carga inicial
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Timeout: Supabase no respondió en 10 segundos')), 10000)
        );

        const data = await Promise.race([
          activeCartService.getActiveCart(userId, sessionId, terminalId),
          timeoutPromise
        ]);

        if (data) {
          console.log("[CustomerDisplay] Datos cargados para sesión:", sessionId, data);
          setCart(data);
          setStatus(data.status);
          setLoadError(null);
        } else {
          console.log("[CustomerDisplay] No se encontró información para la sesión activa:", sessionId);
        }
      } catch (err) {
        console.error("[CustomerDisplay] Error al cargar carrito:", err.message);
        setLoadError(err.message);
      }
    };

    // Función para iniciar polling como fallback
    const startPolling = () => {
      if (!pollingInterval) {
        console.log("[CustomerDisplay] Iniciando polling de respaldo cada 3s");
        pollingInterval = setInterval(fetchCartSafe, 3000);
      }
    };

    // Función para detener polling
    const stopPolling = () => {
      if (pollingInterval) {
        console.log("[CustomerDisplay] Deteniendo polling (Realtime activo)");
        clearInterval(pollingInterval);
        pollingInterval = null;
      }
    };

    // Función para reconectar Realtime con backoff exponencial
    const scheduleReconnect = () => {
      if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
        console.warn("[CustomerDisplay] Máximo de reintentos alcanzado, usando solo polling");
        startPolling();
        return;
      }

      const delay = BASE_RECONNECT_DELAY * Math.pow(2, reconnectAttempts);
      console.log(`[CustomerDisplay] Reconexión programada en ${delay}ms (intento ${reconnectAttempts + 1}/${MAX_RECONNECT_ATTEMPTS})`);

      reconnectTimeout = setTimeout(() => {
        reconnectAttempts++;
        console.log(`[CustomerDisplay] Reintentando suscripción Realtime (intento ${reconnectAttempts})`);
        setupSubscription();
      }, delay);
    };

    // Función para configurar la suscripción Realtime
    const setupSubscription = () => {
      const subSpecific = activeCartService.subscribeToCart(
        userId,
        sessionId,
        (newCart) => {
          if (newCart) {
            console.log("[CustomerDisplay] Cambio detectado para sesión:", sessionId, newCart);
            setCart(newCart);
            setStatus(newCart.status);
            // Resetear contador de reconexiones en éxito
            reconnectAttempts = 0;
          }
        },
        terminalId,
      );

      if (!subSpecific) {
        console.warn("[CustomerDisplay] No se pudo crear suscripción Realtime, activando polling");
        startPolling();
        scheduleReconnect();
      } else {
        console.log("[CustomerDisplay] Suscripción Realtime activa para sesión:", sessionId);
        // Monitorear estado de la suscripción
        if (subSpecific && typeof subSpecific === 'object') {
          // La suscripción se creó, confiar en ella
          // El polling se activará solo si hay error de conexión
        }
      }

      return subSpecific;
    };

    // 1. Carga inicial inmediata
    console.log("[CustomerDisplay] Cargando carrito para sesión:", sessionId, "usuario:", userId);
    fetchCartSafe();

    // 2. Configurar suscripción Realtime
    let activeSubscription = setupSubscription();

    // 3. Polling de respaldo: solo se activa si Realtime no está disponible
    // Se verifica periódicamente si la suscripción sigue activa
    const healthCheck = setInterval(() => {
      // Si no hay suscripción activa, activar polling
      if (!activeSubscription) {
        startPolling();
      }
    }, 10000);

    return () => {
      if (activeSubscription) activeSubscription.unsubscribe();
      stopPolling();
      clearTimeout(reconnectTimeout);
      clearInterval(healthCheck);
    };
  }, [userId, sessionId, terminalId]);

  const getScaleClass = (count) => {
    if (count <= 3) return 'scale-large';
    if (count <= 8) return 'scale-medium';
    if (count <= 15) return 'scale-small';
    if (count <= 25) return 'scale-xsmall';
    return 'scale-xxsmall';
  };

  const itemCount = cart?.cart_data?.length || 0;
  const isCompact = itemCount > 8;
  const taxEnabled = cart?.show_taxes === true;

  // Temporizador para regresar a pantalla de bienvenida después de completar venta
  useEffect(() => {
    if (status === "completed") {
      const timer = setTimeout(() => {
        // Resetear a pantalla de bienvenida
        setCart(null);
        setStatus("active");
      }, 3000); // 3 segundos después de completar la venta

      return () => clearTimeout(timer);
    }
  }, [status]);

  if (!userId) {
    return (
      <div className="customer-display-error">
        <h1 className="welcome-text">Configuración Requerida</h1>
        <p className="welcome-subtext">
          Esta pantalla necesita el identificador del vendedor para funcionar.
          Por favor, abra esta ruta con el parámetro '?u=UUID' correspondiente.
        </p>
      </div>
    );
  }

  // Verificando token
  if (tokenValid === null) {
    return (
      <div className="customer-display-welcome">
        <h1 className="welcome-text">Verificando acceso...</h1>
      </div>
    );
  }

  // Token inválido
  if (tokenValid === false) {
    return (
      <div className="customer-display-error">
        <h1 className="welcome-text">Acceso No Autorizado</h1>
        <p className="welcome-subtext">
          El enlace de acceso ha expirado o no es válido.<br />
          Por favor, abra la pantalla del cliente desde el sistema POS.
        </p>
      </div>
    );
  }

  // Mostrar error de carga con opción de reintentar
  if (loadError && !cart) {
    return (
      <div className="customer-display-error">
        <h1 className="welcome-text">Error de Conexión</h1>
        <p className="welcome-subtext">
          No se pudo conectar con el servidor.<br />
          {loadError}
        </p>
        <button
          onClick={() => { setLoadError(null); window.location.reload(); }}
          style={{
            marginTop: '2rem',
            padding: '0.75rem 2rem',
            background: '#6366f1',
            color: '#fff',
            border: 'none',
            borderRadius: '0.5rem',
            fontSize: '1rem',
            cursor: 'pointer'
          }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  // Mostrar pantalla de bienvenida si:
  // 1. No hay carrito (null)
  // 2. El carrito está vacío Y el status es 'active'
  const shouldShowWelcome =
    !cart || (cart.cart_data?.length === 0 && status === "active");

  if (shouldShowWelcome) {
    return (
      <div className="customer-display-welcome">
        <div className="welcome-logo-container">
          <img src={logo} alt="NEXUM POS" className="welcome-brand-logo" />
        </div>
        <h1 className="welcome-text">¡Bienvenido!</h1>
        <p className="welcome-subtext">
          Estamos listos para atenderle. <br />
          Sus productos aparecerán aquí conforme sean escaneados.
        </p>
        <div
          className="footer-clock"
          style={{ marginTop: "4rem", opacity: 0.5 }}
        >
          {currentTime.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`customer-display-container status-${status} ${getScaleClass(itemCount)}`}>
      <div className="display-main">
        <div className="items-column">
          {isCompact ? (
            <>
              <div className="compact-header">
                <span className="col-num">#</span>
                <span className="col-name">Descripción del Producto</span>
                <span className="col-qty">Cant.</span>
                <span className="col-total">Subtotal</span>
              </div>
              <div className="items-list compact-mode">
                {cart?.cart_data.map((item, index) => (
                  <div
                    key={`${item.id}-${index}`}
                    className="compact-row item-animate"
                  >
                    <span className="col-num">{index + 1}</span>
                    <span className="col-name">{item.name}</span>
                    <span className="col-qty">x{item.quantity}</span>
                    <span className="col-total">
                      ${(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="items-header">
                <span>Descripción del Producto</span>
                <div className="header-right">
                  <span>Cant.</span>
                  <span>Subtotal</span>
                </div>
              </div>
              <div className="items-list spacious-mode">
                {cart?.cart_data.map((item, index) => (
                  <div
                    key={`${item.id}-${index}`}
                    className="item-row item-animate"
                  >
                    <div className="item-info">
                      <span className="item-name">{item.name}</span>
                      <span className="item-price">
                        ${parseFloat(item.price).toFixed(2)} por unidad
                      </span>
                    </div>
                    <div className="item-values">
                      <span className="item-qty">x{item.quantity}</span>
                      <span className="item-total">
                        ${(item.price * item.quantity).toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="summary-column">
          {taxEnabled && (
            <div className="total-card pop-animate mb-4 pb-4 border-b border-indigo-500/30">
              <div className="flex justify-between items-center mb-2">
                <span className="text-indigo-200 text-sm font-medium">Subtotal</span>
                <span className="text-white text-lg font-semibold">
                  ${(parseFloat(cart?.total || 0) / (1 + taxPercentage / 100)).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-indigo-200 text-sm font-medium">Impuestos ({taxPercentage}%)</span>
                <span className="text-white text-lg font-semibold">
                  ${(parseFloat(cart?.total || 0) - (parseFloat(cart?.total || 0) / (1 + taxPercentage / 100))).toFixed(2)}
                </span>
              </div>
            </div>
          )}
          <div className="total-card pop-animate">
            <span className="total-label">Total a Pagar</span>
            <span className="total-value">
              ${parseFloat(cart?.total || 0).toFixed(2)}
            </span>
          </div>

          {status === "processing" && (
            <div className="payment-info pop-animate">
              <div className="info-row">
                <span className="info-label">Método de Pago</span>
                <span className="info-value">
                  {cart.payment_method || "A definir"}
                </span>
              </div>
              {parseFloat(cart.amount_received) > 0 && (
                <>
                  <div className="info-row">
                    <span className="info-label">Efectivo Recibido</span>
                    <span className="info-value">
                      ${parseFloat(cart.amount_received).toFixed(2)}
                    </span>
                  </div>
                  <div className="info-row change-row">
                    <span className="info-label">Su Cambio</span>
                    <span className="info-value cambio-value">
                      ${parseFloat(cart.change_amount).toFixed(2)}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <footer className="display-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <img src={logo} alt="Logo" className="footer-logo-img" />
            <span className="store-name-footer">NEXUM POS</span>
          </div>
          <span className="datetime-footer">
            {currentTime.toLocaleDateString([], {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}{" "}
            |{" "}
            {currentTime.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </span>
        </div>
      </footer>
    </div>
  );
};

export default CustomerDisplay;
