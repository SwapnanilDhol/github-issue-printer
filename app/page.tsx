import Link from "next/link";

export default function HomePage() {
  return (
    <main className="page home-page">
      <section className="card">
        <h1>GitHub Issue Printer</h1>
        <p>
          This minimal Next.js build is ready to receive GitHub webhooks and
          broadcast fresh issues to a paired thermal printer. Connect the
          printer, start monitoring, and you are good to go.
        </p>
        <div className="next-steps">
          <p>Next steps:</p>
          <ul>
            <li>Configure a GitHub webhook targeting /api/github-webhook</li>
            <li>Implement the printer bridge using Web Bluetooth on the client</li>
            <li>Stream new issues to the browser via Server Actions or SSE</li>
          </ul>
        </div>
        <Link className="cta-button" href="/printer">
          Open Printer Console
        </Link>
      </section>
    </main>
  );
}
