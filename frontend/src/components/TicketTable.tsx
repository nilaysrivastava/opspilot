import type { Ticket } from "@/lib/api";

export function TicketTable({ tickets }: { tickets: Ticket[] }) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Subject</th>
          <th>Customer</th>
          <th>Status</th>
          <th>Category</th>
          <th>Priority</th>
        </tr>
      </thead>
      <tbody>
        {tickets.map((t) => (
          <tr key={t.id}>
            <td>
              <code>{t.id}</code>
            </td>
            <td title={t.body}>{t.subject}</td>
            <td>{t.customer}</td>
            <td>{t.status}</td>
            <td>{t.category ?? "-"}</td>
            <td className={t.priority === "urgent" ? "urgent" : ""}>{t.priority ?? "-"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
