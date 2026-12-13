"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "3rem", color: "#1c2452", background: "#f2f3ef" }}>
        <h1 style={{ fontSize: "2.5rem" }}>StyleAI is having trouble loading.</h1>
        <p>Please try again in a moment.</p>
        <button type="button" onClick={reset} style={{ marginTop: "1rem", padding: ".7rem 1.2rem", borderRadius: 999, background: "#1c2452", color: "white", border: 0 }}>
          Try again
        </button>
      </body>
    </html>
  );
}
