import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, GraduationCap, Layers, ShieldCheck } from 'lucide-react';
import {
  api,
  clearSession,
  getStoredToken,
  getStoredUser,
  hasPermission,
  saveSession,
  stopSpeaking,
} from './services/api';
import Navbar from './components/Navbar';
import AccessPortal from './components/AccessPortal';
import EcosystemSimulatorModal from './components/EcosystemSimulatorModal';
import StudentWorkspace from './components/StudentWorkspace';
import TeacherPanel from './components/TeacherPanel';
import ExecutiveDashboard from './components/ExecutiveDashboard';

function getWorkspaceAccess(user) {
  if (!user) {
    return {
      canStudentWorkspace: false,
      canTeacherWorkspace: false,
      canGovernanceWorkspace: false,
      enabledModules: [],
    };
  }
  const canStudentWorkspace = hasPermission(user, 'submissions:create_own');
  const canTeacherWorkspace =
    hasPermission(user, 'submissions:review_group') ||
    hasPermission(user, 'activities:create') ||
    hasPermission(user, 'activities:generate_ai') ||
    hasPermission(user, 'submissions:create_for_student');
  const canGovernanceWorkspace =
    hasPermission(user, 'analytics:school_view') ||
    hasPermission(user, 'analytics:export_research') ||
    hasPermission(user, 'entities:manage');

  const enabledModules = [];
  if (canTeacherWorkspace) {
    enabledModules.push({
      id: 'teacher',
      label: 'Gestión Docente & Tareas',
      icon: GraduationCap,
    });
  }
  if (canGovernanceWorkspace) {
    enabledModules.push({
      id: 'governance',
      label: 'Gobernanza & Entidades BD',
      icon: ShieldCheck,
    });
  }
  if (canStudentWorkspace) {
    enabledModules.push({
      id: 'student',
      label: 'Espacio Estudiante',
      icon: BookOpen,
    });
  }

  return {
    canStudentWorkspace,
    canTeacherWorkspace,
    canGovernanceWorkspace,
    enabledModules,
  };
}

function getDefaultModuleForUser(user) {
  if (!user) return null;
  const { canStudentWorkspace, canTeacherWorkspace, canGovernanceWorkspace, enabledModules } =
    getWorkspaceAccess(user);

  if ((user.rol === 'direccion' || user.rol === 'inspeccion') && canGovernanceWorkspace) {
    return 'governance';
  }
  if (user.rol === 'docente' && canTeacherWorkspace) {
    return 'teacher';
  }
  if (user.rol === 'estudiante' && canStudentWorkspace) {
    return 'student';
  }
  if (canGovernanceWorkspace) return 'governance';
  if (canTeacherWorkspace) return 'teacher';
  if (canStudentWorkspace) return 'student';
  return enabledModules[0]?.id || null;
}

export default function App() {
  const [user, setUser] = useState(() => getStoredUser());
  const [activeModule, setActiveModule] = useState(() => getDefaultModuleForUser(getStoredUser()));
  const [demoUsers, setDemoUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [health, setHealth] = useState(null);
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [portalError, setPortalError] = useState('');

  const fetchBootstrap = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const hasToken = Boolean(getStoredToken());
      const [healthRes, usersRes, meRes] = await Promise.allSettled([
        api.getReadiness(),
        api.getDemoUsers(),
        hasToken ? api.getMe() : Promise.resolve(null),
      ]);

      if (healthRes.status === 'fulfilled') {
        setHealth(healthRes.value);
      }
      if (usersRes.status === 'fulfilled') {
        setDemoUsers(usersRes.value.users || []);
        setPortalError('');
      } else {
        setPortalError(
          'No se pudo conectar con el backend en /api/v1. Verificá que el servidor FastAPI esté ejecutándose en el puerto 8080.',
        );
      }
      if (hasToken) {
        if (meRes.status === 'fulfilled' && meRes.value) {
          const freshUser = meRes.value?.id ? meRes.value : meRes.value?.user;
          if (freshUser) {
            saveSession(null, freshUser);
            setUser(freshUser);
          }
        } else if (meRes.status === 'rejected') {
          clearSession();
          setUser(null);
          setActiveModule(null);
        }
      }
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
    const interval = setInterval(() => {
      api
        .getReadiness()
        .then((res) => setHealth(res))
        .catch(() => setHealth(null));
    }, 30000);
    return () => clearInterval(interval);
  }, [fetchBootstrap]);

  const workspaceAccess = useMemo(() => getWorkspaceAccess(user), [user]);

  useEffect(() => {
    if (!user) {
      setActiveModule(null);
      return;
    }
    const { enabledModules } = workspaceAccess;
    if (enabledModules.length === 0) {
      setActiveModule(null);
      return;
    }
    const isStillEnabled = enabledModules.some((m) => m.id === activeModule);
    if (!isStillEnabled) {
      setActiveModule(getDefaultModuleForUser(user));
    }
  }, [user, workspaceAccess, activeModule]);

  const applyAuthenticatedUser = (token, nextUser) => {
    saveSession(token, nextUser);
    setUser(nextUser);
    setActiveModule(getDefaultModuleForUser(nextUser));
    setPortalError('');
  };

  const handleLoginByCode = async (codigo) => {
    const cleanCode = (codigo || '').trim().toUpperCase();
    if (!cleanCode) {
      setPortalError('Ingresá un código de entidad válido (ej: DOC-12-201).');
      return;
    }
    setPortalError('');
    try {
      const res = await api.login({ codigo: cleanCode });
      applyAuthenticatedUser(res.access_token, res.user);
    } catch (err) {
      setPortalError(err.message || `No se encontró una entidad activa con el código "${cleanCode}".`);
    }
  };

  const handleLoginUser = async (userObj) => {
    setPortalError('');
    try {
      const res = await api.login({
        codigo: userObj.codigo_acceso || null,
        user_id: userObj.id,
        email: userObj.email,
      });
      applyAuthenticatedUser(res.access_token, res.user);
    } catch (err) {
      setPortalError(err.message || 'No se pudo iniciar sesión con este usuario.');
    }
  };

  const handleAuthenticatedFromSim = (token, authenticatedUser) => {
    applyAuthenticatedUser(token, authenticatedUser);
  };

  const handleLogout = () => {
    stopSpeaking();
    clearSession();
    setUser(null);
    setActiveModule(null);
  };

  const isStudentMode = Boolean(user && activeModule === 'student');

  return (
    <div className={`app-shell ${isStudentMode ? 'theme-student' : ''}`}>
      <Navbar
        user={user}
        health={health}
        demoUsers={demoUsers}
        onQuickSwitchUser={handleLoginUser}
        onOpenSimulator={() => setSimModalOpen(true)}
        onLogout={handleLogout}
        onGoHome={handleLogout}
      />

      <main className="main-container" role="main">
        {!user ? (
          <AccessPortal
            demoUsers={demoUsers}
            loadingUsers={loadingUsers}
            onLoginByCode={handleLoginByCode}
            onLoginUser={handleLoginUser}
            onOpenSimulator={() => setSimModalOpen(true)}
            error={portalError}
          />
        ) : (
          <>
            {workspaceAccess.enabledModules.length > 1 && (
              <nav
                className="module-switcher-bar"
                aria-label="Módulos habilitados para tu rol"
              >
                <div className="module-switcher-label">
                  <Layers size={16} aria-hidden="true" />
                  <span>
                    Módulos Habilitados para tu Rol ({user.role_nombre || user.rol}):
                  </span>
                </div>
                <div className="module-switcher-actions" role="tablist">
                  {workspaceAccess.enabledModules.map((mod) => {
                    const IconComp = mod.icon;
                    const isActive = activeModule === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`module-pill-btn ${isActive ? 'active' : ''}`}
                        onClick={() => {
                          stopSpeaking();
                          setActiveModule(mod.id);
                        }}
                      >
                        <IconComp size={16} aria-hidden="true" />
                        {mod.label}
                      </button>
                    );
                  })}
                </div>
              </nav>
            )}

            {activeModule === 'student' ? (
              <StudentWorkspace user={user} />
            ) : activeModule === 'teacher' ? (
              <TeacherPanel user={user} demoUsers={demoUsers} />
            ) : activeModule === 'governance' ? (
              <ExecutiveDashboard user={user} onRefreshDirectory={fetchBootstrap} />
            ) : (
              <section className="card" style={{ textAlign: 'center', padding: '44px 24px' }}>
                <ShieldCheck size={36} color="#d97706" style={{ marginBottom: '10px' }} />
                <h2 style={{ margin: '0 0 8px' }}>Rol sin módulos habilitados actualmente</h2>
                <p style={{ margin: '0 auto', maxWidth: '520px', color: 'var(--text-muted)' }}>
                  Tu entidad <strong>{user.codigo_acceso || user.email}</strong> (rol{' '}
                  <strong>{user.role_nombre || user.rol}</strong>) no posee permisos activos asignados
                  en la base de datos. Solicitá a Dirección o Inspección que habilite permisos para este rol.
                </p>
              </section>
            )}
          </>
        )}
      </main>

      <EcosystemSimulatorModal
        isOpen={simModalOpen}
        onClose={() => setSimModalOpen(false)}
        onAuthenticated={handleAuthenticatedFromSim}
      />
    </div>
  );
}
