import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute, PublicOnlyRoute } from '@/core/auth/guards'
import { AppLayout } from '@/layout/AppLayout'
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage'
import { RegisterPage } from '@/features/auth/pages/RegisterPage'
import { AgendaPage } from '@/features/agenda/pages/AgendaPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { FaturamentoPage } from '@/features/financeiro/pages/FaturamentoPage'
import { PacotesPage } from '@/features/financeiro/pages/PacotesPage'
import { PagamentosPage } from '@/features/financeiro/pages/PagamentosPage'
import { ParcelasPage } from '@/features/financeiro/pages/ParcelasPage'
import { ManagerPsychologistsPage } from '@/features/manager/pages/ManagerPsychologistsPage'
import { ArchivedPatientsPage } from '@/features/patients/pages/ArchivedPatientsPage'
import { PatientSessionsPage } from '@/features/patients/pages/PatientSessionsPage'
import { PatientFinancePage } from '@/features/patients/pages/PatientFinancePage'
import { PatientRecordEdit } from '@/features/patients/pages/PatientRecordEdit'
import { PatientRecordView } from '@/features/patients/pages/PatientRecordView'
import { PatientShell } from '@/features/patients/pages/PatientShell'
import { PatientSoonPage } from '@/features/patients/pages/PatientSoonPage'
import { PatientsListPage } from '@/features/patients/pages/PatientsListPage'
import { SessionPage } from '@/features/session/pages/SessionPage'
import { ComingSoonPage } from '@/shared/components/ComingSoonPage'
import { PSICOLOGO_NAV } from '@/layout/navigation'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/cadastro" element={<RegisterPage />} />
        <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
      </Route>

      {/* Fora do PublicOnlyRoute: o link do e-mail precisa funcionar mesmo com alguém logado. */}
      <Route path="/nova-senha" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute roles={['PSICOLOGO']} />}>
        <Route element={<AppLayout />}>
          <Route path="/painel" element={<DashboardPage />} />
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/sessao" element={<SessionPage />} />

          <Route path="/financeiro" element={<PagamentosPage />} />
          <Route path="/financeiro/faturamento" element={<FaturamentoPage />} />
          <Route path="/financeiro/pacotes" element={<PacotesPage />} />
          <Route path="/financeiro/pacotes/parcelas" element={<ParcelasPage />} />

          <Route path="/pacientes" element={<PatientsListPage />} />
          <Route path="/pacientes/arquivados" element={<ArchivedPatientsPage />} />
          <Route path="/pacientes/:id" element={<PatientShell />}>
            <Route index element={<PatientRecordView />} />
            <Route path="editar" element={<PatientRecordEdit />} />
            <Route path="sessoes" element={<PatientSessionsPage />} />
            <Route path="anotacoes" element={<Navigate to="../sessoes" replace />} />
            <Route path="financeiro" element={<PatientFinancePage />} />
            <Route path=":aba" element={<PatientSoonPage />} />
          </Route>

          {PSICOLOGO_NAV.filter((i) => !['/painel', '/pacientes', '/agenda', '/sessao', '/financeiro'].includes(i.to)).map((item) => (
            <Route key={item.to} path={item.to} element={<ComingSoonPage title={item.label} />} />
          ))}
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['GESTOR']} />}>
        <Route element={<AppLayout />}>
          <Route path="/gestor/psicologos" element={<ManagerPsychologistsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
