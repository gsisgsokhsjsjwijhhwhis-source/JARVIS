import { LoaderCircle } from "lucide-react";
export default function Loading() {
  return <main className="auth-loading" role="status"><LoaderCircle className="spin" size={22} /><span>Loading JARVIS...</span></main>;
}
