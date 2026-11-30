import Link from "next/link";

export default function NotFound() {
  return (
    <main className="login-page">
      <div className="login-card">
        <h1 className="login-title" data-text="Lost in the fog">
          Lost in the fog
        </h1>
        <p className="login-note">There&apos;s nothing at this address.</p>
        <Link className="primary-btn" href="/">
          Back home
        </Link>
      </div>
    </main>
  );
}
