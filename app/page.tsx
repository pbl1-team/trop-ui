import LandingPage from "@/app/LandingPage";
import ReportForm from "@/app/ReportForm";

export default function Page() {
    return (
        <div className="min-h-screen bg-linear-60 from-bg to-bg-accent px-20">
            <LandingPage/>
            <ReportForm />
        </div>
    )
}