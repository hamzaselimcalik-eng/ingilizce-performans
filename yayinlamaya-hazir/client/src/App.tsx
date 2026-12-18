import { Component, lazy, Suspense, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, ToastProvider, useAuth } from "./lib/context.tsx";
import { prefs } from "./lib/prefs.ts";
import { Layout } from "./components/Layout.tsx";
import { Button, Empty, Loading } from "./components/ui.tsx";
import { Home } from "./pages/Home.tsx";
import { Play } from "./pages/Play.tsx";
import { Join } from "./pages/Join.tsx";
import { Explore, Library, QuizDetail } from "./pages/Quizzes.tsx";
import { Leaderboard, Stats } from "./pages/Stats.tsx";
import { AuthPage, Profile } from "./pages/Profile.tsx";

const Editor = lazy(() => import("./pages/Editor.tsx"));
const Room = lazy(() => import("./game/Room.tsx"));

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="mx-auto max-w-lg p-6"><Empty icon="bolt" title="Bir şeyler ters gitti" action={<Button onClick={() => location.assign("/")}>Ana sayfaya dön</Button>}>Sayfayı yenilemeyi deneyebilirsin.</Empty></div>;
  }
}

function Pages() {
  const { loading } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <Loading />;
  return (
    <Boundary key={pathname}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/room/:code" element={<Room />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/play" element={<Play />} />
            <Route path="/join" element={<Join />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/library" element={<Library />} />
            <Route path="/quiz/:id" element={<QuizDetail />} />
            <Route path="/create" element={<Editor />} />
            <Route path="/edit/:id" element={<Editor />} />
            <Route path="/stats" element={<Stats />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="*" element={<Empty icon="compass" title="Sayfa bulunamadı" action={<Button onClick={() => location.assign("/")}>Ana sayfa</Button>} />} />
          </Route>
        </Routes>
      </Suspense>
    </Boundary>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion={prefs.calm ? "always" : "user"}>
      <ToastProvider><AuthProvider><Pages /></AuthProvider></ToastProvider>
    </MotionConfig>
  );
}
