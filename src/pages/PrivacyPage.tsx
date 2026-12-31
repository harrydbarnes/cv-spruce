import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Folio } from "@/components/Folio";
import { downloadWorkspaceBackup } from "@/lib/workspace-backup";
import { inventory, privateMode, switchPrivacy } from "@/lib/workspace-storage";
import { supabase } from "@/lib/supabase";
import Footer from "@/components/Footer";

const actions = {
  keys: "Forget keys",
  local: "Clear this workspace",
  account: "Delete cloud account",
};

export default function PrivacyPage() {
  const { user } = useAuth();
  const [action, choose] = useState<keyof typeof actions>();
  const [confirmation, type] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const mode = privateMode ? "Private session" : user ? "Signed in · " + user.email : "Local workspace";

  async function erase() {
    if (!action || confirmation !== "DELETE" || busy) return;
    setBusy(true);
    report("");
    try {
      const items = inventory(user?.id, action === "keys");
      if (action === "account") {
        if (!user || !supabase) throw new Error();
        const { error } = await supabase.rpc("delete_my_cv_spruce_account");
        if (error) {
          report("Deletion was not confirmed. Sign in again and retry within five minutes. If this persists, the service owner must check account deletion setup.");
          return;
        }
      }
      for (const item of items) item.storage.removeItem(item.key);
      if (user && supabase && action !== "keys") {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) throw error;
      }
      window.location.replace(import.meta.env.BASE_URL + "privacy");
    } catch {
      report("Could not confirm every step. Check your account and browser storage before continuing.");
    } finally { setBusy(false); }
  }

  return <>
    <main id="main-content" tabIndex={-1} className="container mx-auto max-w-3xl space-y-5 px-4 py-6 pb-20 outline-none">
      <Folio title="Privacy centre" label="Your data"><p>{mode}</p></Folio>
      <section className="paper space-y-3 p-5">
        <h2 className="text-xl font-semibold">Private session</h2>
        <p>Start with a blank workspace, separate from your normal data. Cloud sync is off. Reloading or ending the session clears your work. The tab remembers only that private mode is on.</p>
        <p className="text-sm">Switching reloads this tab. Save anything you need first. Browser history, downloads and records kept by services you use are separate.</p>
        <Button disabled={busy} onClick={switchPrivacy}>{privateMode ? "End private session" : "Start private session"}</Button>
      </section>
      <section className="paper space-y-3 p-5">
        <h2 className="text-xl font-semibold">Where your information goes</h2>
        <p>{privateMode ? "This workspace runs in memory." : "This browser stores profiles, applications, job searches and drafts. Optional saved CVs and job descriptions also stay here."} {user && "Your profile, applications, job feeds and supported drafts can also sync through Supabase."}</p>
        <p>Job links are read directly from supported job boards. AI actions send relevant CV or profile details, job text and instructions to the provider you select: Google, Anthropic or OpenAI. This may include contact details. File text extraction runs locally.</p>
        <p>AI keys normally last for this tab. Saved keys are stored unencrypted and expire after seven days, checked when used by the app. Scripts on this site’s shared origin can access browser storage.</p>
        <p>Only this browser can be inspected here. Other devices and tabs may retain copies. Close other CV Spruce tabs before clearing data.</p>
        <Button variant="outline" onClick={() => downloadWorkspaceBackup(user?.id)}>Export workspace JSON</Button>
        <p className="text-sm">Includes locally available profile, Board, feeds and drafts. Excludes keys and separate Quick Tailor uploads. Keep the file private.</p>
      </section>
      <section className="paper space-y-3 p-5">
        <h2 className="text-xl font-semibold">Remove data</h2>
        <p>Clearing removes this workspace’s saved data and keys in this browser. {user && "It signs you out here. Cloud data can return when you sign in again."} Other accounts are separate.</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(actions) as Array<keyof typeof actions>).filter(id => user || id !== "account").map(id =>
            <Button key={id} variant="outline" disabled={busy} onClick={() => { choose(id); type(""); report(""); }}>{actions[id]}</Button>)}
        </div>
        {action && <div className="space-y-3 rounded-xl border p-4">
          <strong>{actions[action]}</strong>
          <p>{action === "account" ? "Permanently delete your login, cloud workspace and this account’s local copy. Sign in within five minutes of deleting. Other device caches and exported files are not erased." :
            action === "keys" ? "Clear saved AI and job-board credentials here. This does not revoke keys with providers." : "This cannot be undone. Export a copy first if needed."}</p>
          <div className="space-y-1">
            <label htmlFor="privacy-delete-confirm" className="block text-sm font-medium">Type DELETE to confirm</label>
            <input id="privacy-delete-confirm" className="block w-full rounded-lg border border-input bg-background p-2" value={confirmation} onChange={e => type(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" disabled={busy || confirmation !== "DELETE"} onClick={erase}>Confirm removal</Button>
            <Button variant="ghost" disabled={busy} onClick={() => { choose(undefined); report(""); }}>Cancel</Button>
          </div>
        </div>}
        {error && <p role="alert">{error}</p>}
      </section>
      <Link className="inline-block underline" to="/profile">Back to profile</Link>
    </main>
    <Footer />
  </>;
}
