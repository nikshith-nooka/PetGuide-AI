import React, { useEffect } from 'react';

/** Any address that isn't a PetGuide screen. The worker sends it with a 404 status (cloudflare/worker.js). */
export const NotFound: React.FC = () => {
  useEffect(() => { document.title = 'Page not found · PetGuide'; }, []);
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-sm text-slate-600">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-slate-900">There's nothing on this page</h1>
        <p className="mt-3 text-slate-700">The address may be mistyped, or the page has moved.</p>
        <a href={import.meta.env.BASE_URL} className="mt-6 inline-flex rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700">Go to PetGuide</a>
      </div>
    </main>
  );
};
