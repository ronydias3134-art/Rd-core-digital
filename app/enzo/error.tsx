"use client";

import React from "react";

export default function EnzoError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      translate="no"
      className="notranslate min-h-screen bg-neutral-950 text-neutral-100 p-6 flex items-center justify-center"
    >
      <div className="max-w-md w-full rounded-xl border border-red-800 bg-neutral-900 p-5 space-y-4">
        <h2 className="text-lg font-bold text-red-400">
          Detalhe do Erro no Cliente
        </h2>
        <p className="text-sm text-neutral-300 break-words">
          {error?.message || "Erro desconhecido na interface."}
        </p>
        {error?.digest ? (
          <p className="text-xs text-neutral-500">Digest: {error.digest}</p>
        ) : null}
        <button
          type="button"
          onClick={() => reset()}
          className="w-full rounded-lg bg-white text-neutral-950 font-semibold py-2 px-4 text-sm"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  );
}
