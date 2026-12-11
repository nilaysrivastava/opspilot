import { AppBar } from "@/components/AppBar";
import { ApiNotice } from "@/components/ApiNotice";
import { AppProvider } from "@/lib/app-context";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <AppBar />
      <main className="app-main">
        <div className="wrap">
          <ApiNotice />
          {children}
        </div>
      </main>
    </AppProvider>
  );
}
