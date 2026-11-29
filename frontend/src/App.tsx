import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useAuth, hasRole } from './lib/auth';
import { useI18n } from './i18n';
import { Landing } from './pages/Landing';
import { Login, Register, VerifyEmail, ForgotPassword, ResetPassword, Consent } from './pages/Auth';
import { Learn } from './pages/Learn';
import { Catalog, CoursePage, Tracks } from './pages/Catalog';
import { LessonPage } from './pages/Lesson';
import { Onboarding, Diagnostic } from './pages/Onboarding';
import { Practice } from './pages/Practice';
import { Profile } from './pages/Profile';
import { PublicCertificate, PublicShare, Legal, DevOutbox } from './pages/Public';
import { Demo } from './pages/Demo';

const Lab = lazy(() => import('./pages/Lab'));
const Admin = lazy(() => import('./pages/Admin'));
const DesignLab = lazy(() => import('./design-lab/DesignLab'));
const DesignLabV2 = lazy(() => import('./design-lab-v2/LabV2'));

function Loading() {
  const { t } = useI18n();
  return <p role="status" className="muted">{t('common.loading')}</p>;
}

function RequireAuth({ children, roles }: { children: ReactNode; roles?: string[] }) {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  if (!me?.authenticated) return <Navigate to={`/entrar?voltar=${encodeURIComponent(loc.pathname)}`} replace />;
  if (me.consentRequired && loc.pathname !== '/consentimento') return <Navigate to="/consentimento" replace />;
  if (roles && !hasRole(me, ...roles)) return <Navigate to="/aprender" replace />;
  return <>{children}</>;
}

export function App() {
  const loc = useLocation();
  // Laboratório de design: rota própria, fora da casca do app, sem login e sem gravar dados.
  // Lab 2 (tema escuro, movimento e ofensiva) em /design-lab/v2; o lab 1 continua em /design-lab.
  if (loc.pathname.startsWith('/design-lab/v2')) {
    return <Suspense fallback={<Loading />}><DesignLabV2 /></Suspense>;
  }
  if (loc.pathname.startsWith('/design-lab')) {
    return <Suspense fallback={<Loading />}><DesignLab /></Suspense>;
  }
  return (
    <Layout>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/entrar" element={<Login />} />
          <Route path="/cadastro" element={<Register />} />
          <Route path="/verificar-email" element={<VerifyEmail />} />
          <Route path="/esqueci-senha" element={<ForgotPassword />} />
          <Route path="/redefinir-senha" element={<ResetPassword />} />
          <Route path="/consentimento" element={<RequireAuth><Consent /></RequireAuth>} />
          <Route path="/boas-vindas" element={<RequireAuth><Onboarding /></RequireAuth>} />
          <Route path="/diagnostico" element={<RequireAuth><Diagnostic /></RequireAuth>} />
          <Route path="/aprender" element={<RequireAuth><Learn /></RequireAuth>} />
          <Route path="/catalogo" element={<Catalog />} />
          <Route path="/cursos/:courseId" element={<CoursePage />} />
          <Route path="/trilhas" element={<Tracks />} />
          <Route path="/aulas/:lessonId" element={<LessonPage />} />
          <Route path="/praticar/*" element={<RequireAuth><Practice /></RequireAuth>} />
          <Route path="/laboratorio" element={<RequireAuth><Lab /></RequireAuth>} />
          <Route path="/perfil/*" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/admin/*" element={<RequireAuth roles={['EDITOR', 'ADMIN']}><Admin /></RequireAuth>} />
          <Route path="/demo/*" element={<Demo />} />
          <Route path="/verificar" element={<PublicCertificate />} />
          <Route path="/verificar/:code" element={<PublicCertificate />} />
          <Route path="/c/:id" element={<PublicShare />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="/dev/caixa-de-saida" element={<DevOutbox />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
