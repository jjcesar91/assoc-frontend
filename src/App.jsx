import { useState, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import './App.css'
import Login from './Login'
import Soci from './pages/Soci'
import Layout from './components/Layout'
import SocietaAnagrafica from './pages/SocietaAnagrafica'
import SocietaImpostazioni from './pages/SocietaImpostazioni'
import SocietaAspetto from './pages/SocietaAspetto';
import AnnoContabile from './pages/AnnoContabile'
import SocietaComunicazioni from './pages/SocietaComunicazioni'
import Modulistica from './pages/Modulistica'
import Faq from './pages/Faq'
import TemplateStampa from './pages/TemplateStampa'
import TemplateRicevuta from './pages/TemplateRicevuta'
import Prodotti from './pages/Prodotti'
import Ricevute from './pages/Ricevute';
import NuovaRicevuta from './pages/NuovaRicevuta';
import Conti from './pages/Conti';
import RicevuteComunicazioni from './pages/RicevuteComunicazioni';
import ScadenziarioComunicazioni from './pages/ScadenziarioComunicazioni';
import Scadenziario from './pages/Scadenziario';
import Automazioni from './pages/Automazioni';
import Contabilita from './pages/Contabilita';
import GruppiSottogruppi from './pages/GruppiSottogruppi';
import FornitoriContabilita from './pages/FornitoriContabilita';
import AttivitaStrutture from './pages/AttivitaStrutture';
import AttivitaConfigurazione from './pages/AttivitaConfigurazione';
import Staff from './pages/Staff';
import Calendario from './pages/Calendario';
import Utenti from './pages/Utenti';
import SuperuserSocieta from './pages/SuperuserSocieta';
import BackofficeLicenze from './pages/BackofficeLicenze';
import Registrazione from './pages/Registrazione';
import BackofficeConfigurazione from './pages/BackofficeConfigurazione';
import BackofficeEmail from './pages/BackofficeEmail';
import BackofficeTicket from './pages/BackofficeTicket';
import Assistenza from './pages/Assistenza';
import ResetPassword from './pages/ResetPassword';
import AreaSoci from './pages/areaSoci/AreaSoci';
import CaricaQuietanza from './pages/CaricaQuietanza'
import RicevutaTelematica from './pages/RicevutaTelematica'
import RicevuteTelematicheConfig from './pages/RicevuteTelematicheConfig';
import RicevuteTelematicheInvio from './pages/RicevuteTelematicheInvio';
import { getHomePath } from './components/menuConfig'
import { SocietaProvider } from './data/SocietaContext'
import { AnnoProvider } from './data/AnnoContext'
import { ConfirmProvider } from './components/ConfirmModal'
import { AlertProvider } from './components/AlertModal'

// Redirect verso un nuovo percorso preservando la querystring (es. ?token=...).
// Usato per /carica-ricevuta → /carica-quietanza: i link già inviati via email
// contengono il vecchio percorso con il token nel query param.
function RedirectPreserveQuery({ to }) {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search }} replace />;
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState('user');
  const [loading, setLoading] = useState(true);

  const clearSession = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user_role');
    localStorage.removeItem('user_features');
    localStorage.removeItem('selectedSocietaId');
    localStorage.removeItem('impersonate_admin_token');
    localStorage.removeItem('impersonate_admin_refresh_token');
    localStorage.removeItem('impersonate_admin_role');
    localStorage.removeItem('impersonate_admin_features');
    window.dispatchEvent(new Event('session-updated'));
  };

  const fetchAndStoreUserInfo = async (token) => {
    if (!token) {
      return null;
    }

    try {
      const res = await fetch('/auth/api/me', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (res.ok) {
        const user = await res.json();
        localStorage.setItem('user_role', user.role || 'user');
        localStorage.setItem('user_features', JSON.stringify(user.features ?? null));
        return user.role || 'user';
      }
      if (res.status === 401 || res.status === 403) {
        return null;
      }
    } catch (e) {
      console.error('Errore caricamento profilo utente', e);
    }
    return null;
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      fetchAndStoreUserInfo(token).then(role => {
        if (role) {
          setUserRole(role);
          setIsAuthenticated(true);
        } else {
          clearSession();
          setUserRole('user');
          setIsAuthenticated(false);
        }
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
  }, []);

  const handleLogin = async (accessToken, refreshToken) => {
    localStorage.removeItem('selectedSocietaId');
    sessionStorage.removeItem('area_soci_associazione_scelta'); // nuova scelta dell'associazione in Area Soci
    localStorage.setItem('token', accessToken);
    if (refreshToken) {
      localStorage.setItem('refresh_token', refreshToken);
    } else {
      localStorage.removeItem('refresh_token');
    }
    const role = await fetchAndStoreUserInfo(accessToken);
    if (role) {
      setUserRole(role);
      setIsAuthenticated(true);
      window.dispatchEvent(new Event('session-updated'));
      return;
    }
    clearSession();
    setUserRole('user');
    setIsAuthenticated(false);
  };

  const handleLogout = () => {
    clearSession();
    sessionStorage.removeItem('area_soci_associazione_scelta');
    setIsAuthenticated(false);
    setUserRole('user');
  };

  if (loading) return <div>Loading...</div>;

  const isSocio = userRole === 'socio';

  return (
    <AlertProvider>
    <ConfirmProvider>
    <SocietaProvider>
      <AnnoProvider>
        <Router>
        <Routes>
          {/* ── Route pubblica: caricamento quietanza tramite token (nessuna autenticazione) ── */}
          <Route path="/carica-quietanza" element={<CaricaQuietanza />} />
          <Route path="/carica-ricevuta" element={<RedirectPreserveQuery to="/carica-quietanza" />} />

          {/* ── Route pubblica: compilazione/stampa modulo da parte del socio (nessuna autenticazione) ──
               Intenzionalmente non presente in MENU_STRUCTURE: raggiungibile solo tramite link diretto. */}
          <Route path="/ricevuta-telematica/:societaId" element={<RicevutaTelematica />} />

          {/* ── Route pubblica: registrazione di una nuova associazione (licenza Free in attesa) ── */}
          <Route path="/registrazione" element={<Registrazione />} />

          {/* ── Route pubblica: impostazione password tramite link monouso (token nel frammento #t=) ── */}
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Login: se autenticato come socio → dashboard, altrimenti → /soci */}
          <Route path="/login" element={
            !isAuthenticated
              ? <Login onLoginSuccess={handleLogin} />
              : isSocio
                ? <Navigate to="/area-soci" />
                : <Navigate to={getHomePath()} />
          } />

          {/* ── Area Soci (solo role=socio) ── */}
          <Route path="/area-soci/*" element={
            isAuthenticated && isSocio
              ? <AreaSoci onLogout={handleLogout} />
              : isAuthenticated
                ? <Navigate to="/soci" />
                : <Navigate to="/login" />
          } />

          {/* ── Route admin/staff (non accessibili ai soci) ── */}
          <Route path="/soci" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Soci">
              <Soci />
            </Layout>
          ) : isAuthenticated ? <Navigate to="/area-soci" /> : <Navigate to="/login" />} />
          <Route path="/societa/anagrafica" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Anagrafica Società">
              <SocietaAnagrafica />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/societa/anno-contabile" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Anno Contabile">
              <AnnoContabile />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/societa/comunicazioni" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Comunicazioni">
              <SocietaComunicazioni />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/societa/impostazioni" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Impostazioni Società">
              <SocietaImpostazioni />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/societa/aspetto" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Frontend Soci">
              <SocietaAspetto />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/modulistica" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Modulistica">
              <Modulistica />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/ricevute-telematiche" element={<Navigate to="/ricevute-telematiche/configurazione" replace />} />
          <Route path="/ricevute-telematiche/configurazione" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Ricevute Telematiche - Configurazione">
              <RicevuteTelematicheConfig />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/ricevute-telematiche/invio" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Ricevute Telematiche - Invio Ricevute">
              <RicevuteTelematicheInvio />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/modulistica/template" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Footer">
              <TemplateStampa />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/assistenza" element={isAuthenticated && !isSocio ? (
            userRole === 'superuser' ? <Navigate to="/backoffice/ticket" replace /> : (
              <Layout onLogout={handleLogout} title="Assistenza">
                <Assistenza />
              </Layout>
            )
          ) : isAuthenticated ? <Navigate to="/area-soci" /> : <Navigate to="/login" />} />
          <Route path="/faq" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="FAQ / Guida">
              <Faq />
            </Layout>
          ) : isAuthenticated ? <Navigate to="/area-soci" /> : <Navigate to="/login" />} />
          <Route path="/prodotti" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Prodotti">
              <Prodotti />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/nuova-ricevuta" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Nuova Ricevuta">
              <NuovaRicevuta />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/ricevute" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Ricevute">
              <Ricevute />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/ricevute/conti" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Configurazione Conti">
              <Conti />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/ricevute/comunicazioni" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Comunicazioni Ricevute">
              <RicevuteComunicazioni />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/ricevute/template" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Footer">
              <TemplateRicevuta />
            </Layout>
          ) : <Navigate to="/login" />} />
          {/* Redirect vecchi percorsi per compatibilità */}
          <Route path="/pagamenti" element={<Navigate to="/ricevute" replace />} />
          <Route path="/pagamenti/conti" element={<Navigate to="/ricevute/conti" replace />} />
          <Route path="/pagamenti/template" element={<Navigate to="/ricevute/template" replace />} />
          <Route path="/nuovo-pagamento" element={<Navigate to="/nuova-ricevuta" replace />} />
          <Route path="/ordini" element={<Navigate to="/ricevute" replace />} />
          <Route path="/ordini/conti" element={<Navigate to="/ricevute/conti" replace />} />
          <Route path="/ordini/comunicazioni" element={<Navigate to="/ricevute/comunicazioni" replace />} />
          <Route path="/ordini/template" element={<Navigate to="/ricevute/template" replace />} />
          <Route path="/nuovo-ordine" element={<Navigate to="/nuova-ricevuta" replace />} />
          <Route path="/scadenziario" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Scadenziario">
              <Scadenziario />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/scadenziario/comunicazioni" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Scadenziario - Comunicazioni">
              <ScadenziarioComunicazioni />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/comunicazioni/automazioni" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Automazioni">
              <Automazioni />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/contabilita/operazioni" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Contabilità - Prima Nota">
              <Contabilita />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/contabilita" element={<Navigate to="/contabilita/operazioni" />} />
          <Route path="/contabilita/gruppi" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Contabilità - Gruppi / Sottogruppi">
              <GruppiSottogruppi />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/contabilita/fornitori" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Contabilità - Fornitori">
              <FornitoriContabilita />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/attivita/calendario" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Attività - Calendario">
              <Calendario />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/attivita/strutture" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Attività - Strutture">
              <AttivitaStrutture />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/attivita/configurazione" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Attività - Tipo Attività">
              <AttivitaConfigurazione />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/attivita/tecnici" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Attività - Staff">
              <Staff />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/amministrazione/utenti" element={isAuthenticated && !isSocio ? (
            <Layout onLogout={handleLogout} title="Amministrazione - Utenti">
              <Utenti />
            </Layout>
          ) : <Navigate to="/login" />} />
          <Route path="/amministrazione/societa" element={isAuthenticated && userRole === 'superuser' ? (
            <Layout onLogout={handleLogout} title="Amministrazione - Società">
              <SuperuserSocieta />
            </Layout>
          ) : isAuthenticated ? <Navigate to="/soci" /> : <Navigate to="/login" />} />
          <Route path="/backoffice/iscrizioni" element={isAuthenticated && userRole === 'superuser' ? (
            <Layout onLogout={handleLogout} title="Backoffice - Licenze">
              <BackofficeLicenze />
            </Layout>
          ) : isAuthenticated ? <Navigate to="/soci" /> : <Navigate to="/login" />} />
          <Route path="/backoffice/email" element={isAuthenticated && userRole === 'superuser' ? (
            <Layout onLogout={handleLogout} title="Backoffice - Comunicazioni">
              <BackofficeEmail />
            </Layout>
          ) : isAuthenticated ? <Navigate to="/soci" /> : <Navigate to="/login" />} />
          <Route path="/backoffice/ticket" element={isAuthenticated && userRole === 'superuser' ? (
            <Layout onLogout={handleLogout} title="Backoffice - Ticket">
              <BackofficeTicket />
            </Layout>
          ) : isAuthenticated ? <Navigate to="/soci" /> : <Navigate to="/login" />} />
          <Route path="/backoffice/configurazione" element={isAuthenticated && userRole === 'superuser' ? (
            <Layout onLogout={handleLogout} title="Backoffice - Aspetto">
              <BackofficeConfigurazione />
            </Layout>
          ) : isAuthenticated ? <Navigate to="/soci" /> : <Navigate to="/login" />} />
          <Route path="/" element={isAuthenticated
            ? isSocio ? <Navigate to="/area-soci" /> : <Navigate to={getHomePath()} />
            : <Navigate to="/login" />
          } />
        </Routes>
      </Router>
      </AnnoProvider>
    </SocietaProvider>
    </ConfirmProvider>
    </AlertProvider>
  )
}

export default App
