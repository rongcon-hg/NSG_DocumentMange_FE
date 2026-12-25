import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import './App.css';

import PrivateRoute from './Page/Authentication/PrivateRoute';
import ProtectedRoute from './components/ProtectedRoute';
import NotAuthorized from './components/Notauthorized';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { SystemConfigProvider } from './context/SystemConfigContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { FloatButton, Spin } from 'antd';
import { UpOutlined } from '@ant-design/icons';

import Sidebar from './Page/Navbar/Navbar';
import AppHeader from './Page/Navbar/Header';
import ChatbotWidget from './components/ChatbotWidget/ChatbotWidget.jsx';
import OnlineUsersWidget from './components/OnlineUsers/OnlineUsersWidget.jsx';
import AutoLogoutHandler from './components/AutoLogoutHandler.jsx';
import { TetFallingBlossoms } from './components/TetDecorations.jsx';

// Lazy-load các trang theo route để tách chunk nhỏ hơn và giảm RAM khởi tạo trình duyệt
const Dashboard = lazy(() => import('./Page/Dashboard/Dashboard'));
const CreateDocument = lazy(() => import('./Page/Documents/CreateDocument'));
const UpdateDocumentPage = lazy(() => import('./Page/Documents/UpdateDocument'));
const SentDocumentList = lazy(() => import('./Page/Documents/SentDocumentList.jsx'));
const ReceivedDocumentList = lazy(() => import('./Page/Documents/ReceivedDocumentList.jsx'));
const AllRepliedDoc = lazy(() => import('./Page/Reply/getAllRepliedDoc'));
const Replylist = lazy(() => import('./Page/Reply/replyDoc'));
const EditRepliedDoc = lazy(() => import('./Page/Reply/EditRepliedDoc'));
const BGHReviewPage = lazy(() => import('./Page/Reply/BGHReviewPage'));
const DocVariantPage = lazy(() => import('./Page/DocVariant/DocVariantPage'));
const DriveConfig = lazy(() => import('./Page/DriveConfig/DriveConfig.jsx'));
const Members = lazy(() => import('./Page/Members/Menber'));
const SignatureSettings = lazy(() => import('./Page/Signature/SignatureSettings'));
const SignDocument = lazy(() => import('./Page/Signature/SignDocument'));
const SignedArchive = lazy(() => import('./Page/Signature/SignedArchive'));
const VerifySignaturePage = lazy(() => import('./Page/Signature/VerifySignaturePage'));
const Login = lazy(() => import('./Page/Authentication/Login'));
const ResetPass = lazy(() => import('./Page/Authentication/resetPassword'));
const DepartmentForm = lazy(() => import('./Page/Department/DepartmentForm'));
const Position = lazy(() => import('./Page/Position/PositionFrom'));
const CreateUser = lazy(() => import('./Page/CreateUser/Createuser'));
const UserListPage = lazy(() => import('./Page/CreateUser/UserListPage'));
const UnitList = lazy(() => import('./Page/Units/UnitList'));
const Report = lazy(() => import('./Page/Report/Report.jsx'));
const Statistics = lazy(() => import('./Page/Statistics/statistics.jsx'));
const SchedulePage = lazy(() => import('./Page/Schedule/SchedulePage.jsx'));
const WorkSchedulePage = lazy(() => import('./Page/WorkSchedule/WorkSchedulePage.jsx'));
const VehicleManagementPage = lazy(() => import('./Page/Vehicle/VehicleManagementPage.jsx'));
const KpiDashboard = lazy(() => import('./Page/Schedule/KpiDashboard.jsx'));
const TaskReportPage = lazy(() => import('./Page/Schedule/TaskReportPage.jsx'));
const FocusAxisManagementPage = lazy(() => import('./Page/Schedule/FocusAxisManagementPage.jsx'));
const QuarterlyPlanPage = lazy(() => import('./Page/Schedule/QuarterlyPlanPage.jsx'));
const ChatbotConfig = lazy(() => import('./Page/Chatbot/ChatbotConfig.jsx'));
const BackupConfig = lazy(() => import('./Page/BackupConfig/BackupConfig.jsx'));
const SmtpConfig = lazy(() => import('./Page/SystemConfig/SmtpConfig.jsx'));
const GoogleLoginConfig = lazy(() => import('./Page/SystemConfig/GoogleLoginConfig.jsx'));
const UnitConfigPage = lazy(() => import('./Page/SystemConfig/UnitConfigPage.jsx'));
const ExternalMenuPage = lazy(() => import('./Page/SystemConfig/ExternalMenuPage.jsx'));
const EmulationRegisterPage = lazy(() => import('./Page/Emulation/EmulationRegisterPage.jsx'));
const EmulationListPage = lazy(() => import('./Page/Emulation/EmulationListPage.jsx'));
const EmulationReportPage = lazy(() => import('./Page/Emulation/EmulationReportPage.jsx'));
const EmulationTitlePage = lazy(() => import('./Page/Emulation/EmulationTitlePage.jsx'));
const EmulationDocumentPage = lazy(() => import('./Page/Emulation/EmulationDocumentPage.jsx'));
const EmulationAchievementListPage = lazy(() => import('./Page/Emulation/EmulationAchievementListPage.jsx'));
const EmulationAchievementAddPage = lazy(() => import('./Page/Emulation/EmulationAchievementAddPage.jsx'));
const TrainingRegisterPage = lazy(() => import('./Page/Training/TrainingRegisterPage.jsx'));
const TrainingListPage = lazy(() => import('./Page/Training/TrainingListPage.jsx'));
const TrainingResultReportPage = lazy(() => import('./Page/Training/TrainingResultReportPage.jsx'));
const TrainingReportPage = lazy(() => import('./Page/Training/TrainingReportPage.jsx'));
const SubmitRecordPage = lazy(() => import('./Page/OnlineRecords/SubmitRecordPage.jsx'));
const ManageRecordsPage = lazy(() => import('./Page/OnlineRecords/ManageRecordsPage.jsx'));
const RecordCategoryPage = lazy(() => import('./Page/OnlineRecords/RecordCategoryPage.jsx'));
const RecordAttachmentTypePage = lazy(() => import('./Page/OnlineRecords/RecordAttachmentTypePage.jsx'));
const VerifyDocumentPage = lazy(() => import('./Page/Documents/VerifyDocumentPage.jsx'));
const PublicWorkSchedulePage = lazy(() => import('./Page/WorkSchedule/PublicWorkSchedulePage.jsx'));
const ArchiveManagementPage = lazy(() => import('./Page/Archive/ArchiveManagementPage.jsx'));
const ZaloConfigPage = lazy(() => import('./Page/SystemConfig/ZaloConfigPage.jsx'));
const AIDocumentDrafter = lazy(() => import('./Page/Documents/AIDocumentDrafter.jsx'));
const LegalBasisManagementPage = lazy(() => import('./Page/LegalBasis/LegalBasisManagementPage.jsx'));
const PaperlessMeetingListPage = lazy(() => import('./Page/Meeting/PaperlessMeetingListPage.jsx'));
const PaperlessMeetingRoomPage = lazy(() => import('./Page/Meeting/PaperlessMeetingRoomPage.jsx'));
const ApprovalListPage = lazy(() => import('./Page/Approval/ApprovalListPage.jsx'));
const ApprovalDetailPage = lazy(() => import('./Page/Approval/ApprovalDetailPage.jsx'));
const ApprovalWorkflowConfigPage = lazy(() => import('./Page/Approval/ApprovalWorkflowConfigPage.jsx'));
const LeaveManagementPage = lazy(() => import('./Page/LeaveManagement/LeaveManagementPage.jsx'));

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[260px] w-full">
    <Spin size="large" />
  </div>
);

function App() {
  const [, setIsMobile] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      const isTouchDevice =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      setIsMobile(isTouchDevice);
    };

    checkMobile();
    setIsMounted(true);
  }, []);

  return (
    <ThemeProvider>
      <SystemConfigProvider>
        <Router>
          <AutoLogoutHandler />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/reset-password" element={<ResetPass />} />
              <Route path="/verify/:code" element={<VerifyDocumentPage />} />
              <Route path="/public/work-schedule" element={<PublicWorkSchedulePage />} />
              <Route
                path="/"
                element={
                  <PrivateRoute>
                    <NotificationProvider>
                      <div className="flex flex-col h-screen">
                        <TetFallingBlossoms />
                        <div className="print:hidden">
                          <AppHeader
                            onMenuClick={() => setMobileMenuOpen(true)}
                          />
                        </div>
                        <div className="flex flex-1 overflow-hidden print:overflow-visible">
                          <div className="print:hidden h-full">
                            <Sidebar
                              mobileOpen={mobileMenuOpen}
                              onMobileClose={() => setMobileMenuOpen(false)}
                              onMenuItemClick={() => setMobileMenuOpen(false)}
                            />
                          </div>
                          <div id="main-scroll-container" className="flex-1 p-1 sm:p-2 overflow-y-auto bg-gray-100 print:bg-white print:overflow-visible print:p-0 print:m-0">
                            <Suspense fallback={<PageLoader />}>
                              <Outlet />
                            </Suspense>
                          </div>
                        </div>
                        <div className="print:hidden">
                          <ChatbotWidget />
                        </div>
                        {isMounted && (
                          <FloatButton.BackTop
                            target={() => document.getElementById("main-scroll-container")}
                            icon={<UpOutlined />}
                            type="primary"
                            style={{ right: 24, bottom: 68, zIndex: 9999 }}
                            visibilityHeight={100}
                          />
                        )}
                        {isMounted && <OnlineUsersWidget />}
                      </div>
                    </NotificationProvider>
                  </PrivateRoute>
                }
              >
                <Route path="not-authorized" element={<NotAuthorized />} />
                <Route index element={<Dashboard />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="documents/create" element={<CreateDocument />} />
                <Route path="documents/ai-drafter" element={<AIDocumentDrafter />} />
                <Route path="documents/SentDocumentList" element={<SentDocumentList />} />
                <Route
                  path="documents/ReceivedDocumentList"
                  element={<ReceivedDocumentList />}
                />
                <Route path="/documents/edit/:documentId" element={<UpdateDocumentPage />} />
                <Route path="/members" element={<Members />} />
                <Route path="/signature/settings" element={<SignatureSettings />} />
                <Route path="/signature/sign" element={<SignDocument />} />
                <Route path="/signature/archive" element={<SignedArchive />} />
                <Route path="/signature/verify" element={<VerifySignaturePage />} />
                <Route path="/approval-documents" element={<ApprovalListPage />} />
                <Route path="/approval-documents/:id" element={<ApprovalDetailPage />} />
                <Route path="/approval-workflows" element={<ApprovalWorkflowConfigPage />} />
                <Route path="/replyDoc" element={<Replylist />} />
                <Route path="/getAllRepliedDoc" element={<AllRepliedDoc />} />
                <Route path="/repliedDocs/edit/:id" element={<EditRepliedDoc />} />
                <Route path="/bgh-review" element={<BGHReviewPage />} />
                <Route path="Report" element={<Report />} />
                <Route path="work-schedule" element={<WorkSchedulePage />} />
                <Route path="vehicles" element={<VehicleManagementPage />} />
                <Route path="schedule/work-calendar" element={<WorkSchedulePage />} />
                <Route path="schedule" element={<SchedulePage />} />
                <Route path="schedule/kpi" element={<KpiDashboard />} />
                <Route path="schedule/quarterly-plan" element={<QuarterlyPlanPage />} />
                <Route path="schedule/report" element={<TaskReportPage />} />
                <Route path="schedule/focus-axes" element={<FocusAxisManagementPage />} />
                <Route path="schedule/:tab" element={<SchedulePage />} />
                <Route path="emulation/register" element={<EmulationRegisterPage />} />
                <Route path="emulation/list" element={<EmulationListPage />} />
                <Route path="emulation/report" element={<EmulationReportPage />} />
                <Route path="emulation/titles" element={<EmulationTitlePage />} />
                <Route path="emulation/documents" element={<EmulationDocumentPage />} />
                <Route path="emulation/achievements" element={<EmulationAchievementListPage />} />
                <Route path="emulation/achievements/add" element={<EmulationAchievementAddPage />} />
                <Route path="training/register" element={<TrainingRegisterPage />} />
                <Route path="training/list" element={<TrainingListPage />} />
                <Route path="training/result-report" element={<TrainingResultReportPage />} />
                <Route path="training/report" element={<TrainingReportPage />} />
                <Route path="online-records/submit" element={<SubmitRecordPage />} />
                <Route path="online-records/list" element={<ManageRecordsPage />} />
                <Route path="leave-management" element={<LeaveManagementPage />} />
                <Route element={<ProtectedRoute />}>
                  <Route path="online-records/categories" element={<RecordCategoryPage />} />
                  <Route path="online-records/attachment-types" element={<RecordAttachmentTypePage />} />
                  <Route path="DepartmentForm" element={<DepartmentForm />} />
                  <Route path="Position" element={<Position />} />
                  <Route path="DocVariantPage" element={<DocVariantPage />} />
                  <Route path="DriveConfig" element={<DriveConfig />} />
                  <Route path="CreateUser" element={<CreateUser />} />
                  <Route path="Listusers" element={<UserListPage />} />
                  <Route path="Units" element={<UnitList />} />
                  <Route path="Statistics" element={<Statistics />} />
                  <Route path="ChatbotConfig" element={<ChatbotConfig />} />
                  <Route path="BackupConfig" element={<BackupConfig />} />
                  <Route path="SmtpConfig" element={<SmtpConfig />} />
                  <Route path="GoogleLoginConfig" element={<GoogleLoginConfig />} />
                  <Route path="unit-config" element={<UnitConfigPage />} />
                  <Route path="external-menus" element={<ExternalMenuPage />} />
                  <Route path="zalo-config" element={<ZaloConfigPage />} />
                </Route>
                <Route path="archives" element={<ArchiveManagementPage />} />
                <Route path="legal-bases" element={<LegalBasisManagementPage />} />
                <Route path="meetings" element={<PaperlessMeetingListPage />} />
                <Route path="meetings/:id" element={<PaperlessMeetingRoomPage />} />
              </Route>
            </Routes>
          </Suspense>
        </Router>
      </SystemConfigProvider>
    </ThemeProvider>
  );
}

export default App;
