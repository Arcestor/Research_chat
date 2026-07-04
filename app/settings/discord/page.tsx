export default function DiscordSettingsPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-6 py-8">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Discord Settings</h1>
        <p className="mt-2 text-sm text-slate-600">
          Discord integration settings scaffold.
        </p>
      </header>

      <form className="rounded-lg border border-slate-200 bg-white p-4">
        <label className="block text-sm font-medium text-slate-700" htmlFor="webhook">
          Webhook URL
        </label>
        <input
          id="webhook"
          name="webhook"
          className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
          placeholder="https://discord.com/api/webhooks/..."
          type="url"
        />
        <button
          className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          type="submit"
        >
          Save
        </button>
      </form>
    </main>
  );
}
