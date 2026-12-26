import Link from "next/link";
import { Inbox } from "lucide-react";

export function EmptyState({ title, description, href, action }: { title: string; description: string; href?: string; action?: string }) {
  return (
    <div className="ui-empty-state">
      <span className="ui-empty-icon"><Inbox size={20} aria-hidden="true" /></span>
      <strong>{title}</strong>
      <p>{description}</p>
      {href && action && <Link className="button button-outline" href={href}>{action}</Link>}
    </div>
  );
}
