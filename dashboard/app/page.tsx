import Dashboard from "@/components/Dashboard";
import { getDashboardData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Page() {
  try {
    const data = await getDashboardData();
    return <Dashboard data={data} />;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center px-6 py-16">
        <div className="card w-full p-8">
          <p className="eyebrow">Dashboard belum bisa memuat data</p>
          <h1 className="mt-3 text-3xl font-semibold">
            Koneksi ke <span className="text-cyan-300">gold/eval</span> gagal
          </h1>
          <p className="muted mt-3 text-sm leading-6">{message}</p>

          <div className="card-soft mt-6 p-4 text-sm leading-7">
            <p className="font-semibold text-white">Jalankan secara lokal</p>
            <pre className="mt-2 overflow-auto text-xs text-cyan-200">
{`az login --tenant 7d67c75a-7370-4af4-b7c2-0210d01db957
az account set --subscription 6bfe6081-34f2-49af-9df8-c77c26bcc3d1
npm run dev`}
            </pre>
          </div>

          <div className="card-soft mt-4 p-4 text-sm leading-7">
            <p className="font-semibold text-white">Atau pakai data contoh</p>
            <pre className="mt-2 overflow-auto text-xs text-cyan-200">
{`# PowerShell
$env:USE_SAMPLE_DATA="1"
npm run dev`}
            </pre>
          </div>
        </div>
      </main>
    );
  }
}
