import { Folio } from "@/components/Folio";

export default function Header() {
  return <div className="container mx-auto max-w-3xl px-4 pt-5 pb-4 lg:max-w-5xl">
    <Folio label="Application studio" title="Quick Tailor">
      <p>Tailor your CV to one role, or group similar jobs to reuse a version.</p>
    </Folio>
  </div>;
}
