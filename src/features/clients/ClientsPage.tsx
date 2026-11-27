import React, { useEffect, useMemo, useState } from "react";
import { Building2, Globe, Mail, Phone, Plus, Search, Trash2, Users } from "lucide-react";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import { CLIENT_STATUSES, type Client, type ClientStatus, type Payment, type Project } from "@/types";
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";
import { formatCurrency } from "@/utils/format";

export const ClientsPage: React.FC = () => {
  const { globalSearch, selectedClientId, navigate, refreshCounter, triggerRefresh, addToast, openConfirm } =
    useAppStore();

  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"recent" | "name">("recent");
  const [activeClient, setActiveClient] = useState<Client | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    website: "",
    status: "Lead" as ClientStatus,
    lead_source: "",
    notes: "",
  });

  const load = async () => {
    try {
      const [c, p, pay] = await Promise.all([
        api.listClients(),
        api.listProjects(),
        api.listPayments(),
      ]);
      setClients(c);
      setProjects(p);
      setPayments(pay);
      if (selectedClientId) {
        const found = c.find((x) => x.id === selectedClientId);
        if (found) setActiveClient(found);
      } else if (c.length > 0 && !activeClient) {
        setActiveClient(c[0]);
      }
    } catch (err) {
      addToast({ type: "error", title: "Failed to load clients", description: String(err) });
    }
  };

  useEffect(() => {
    load();
  }, [refreshCounter]);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return clients
      .filter((c) => {
        if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
        if (effectiveSearch) {
          const hay = `${c.name} ${c.company} ${c.email}`.toLowerCase();
          if (!hay.includes(effectiveSearch)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === "name"
          ? a.name.localeCompare(b.name)
          : b.updated_at.localeCompare(a.updated_at)
      );
  }, [clients, statusFilter, effectiveSearch, sortBy]);

  const openModal = (c?: Client) => {
    if (c) {
      setEditing(c);
      setForm({
        name: c.name,
        company: c.company,
        email: c.email,
        phone: c.phone,
        website: c.website,
        status: c.status,
        lead_source: c.lead_source,
        notes: c.notes,
      });
    } else {
      setEditing(null);
      setForm({
        name: "",
        company: "",
        email: "",
        phone: "",
        website: "",
        status: "Lead",
        lead_source: "",
        notes: "",
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      const saved = await api.saveClient({ id: editing?.id ?? null, ...form });
      setActiveClient(saved);
      setModalOpen(false);
      triggerRefresh();
      addToast({ type: "success", title: editing ? "Client updated" : "Client added" });
    } catch (err) {
      addToast({ type: "error", title: "Failed to save client", description: String(err) });
    }
  };

  const handleDelete = (c: Client) => {
    openConfirm({
      title: `Delete client "${c.name}"?`,
      description: "Client record will be deleted. Linked projects will remain but become unassigned.",
      confirmLabel: "Delete Client",
      variant: "danger",
      onConfirm: async () => {
        await api.deleteClient(c.id);
        setActiveClient(null);
        triggerRefresh();
        addToast({ type: "info", title: "Client deleted" });
      },
    });
  };

  const clientProjects = activeClient
    ? projects.filter((p) => p.client_id === activeClient.id)
    : [];
  const clientPayments = activeClient
    ? payments.filter((pay) => pay.client_id === activeClient.id)
    : [];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Clients CRM</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {clients.length} client{clients.length === 1 ? "" : "s"} in database
          </p>
        </div>
        <Button onClick={() => openModal()}>
          <Plus className="w-3.5 h-3.5" />
          Add Client
        </Button>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-52">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients by name, company, or email..."
          />
        </div>
        <Select className="w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          {CLIENT_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
        <Select className="w-36" value={sortBy} onChange={(e) => setSortBy(e.target.value as "recent" | "name")}>
          <option value="recent">Sort: Recent</option>
          <option value="name">Sort: Name</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No clients yet"
          description="Add a client manually or create one automatically through the AI Project Architect."
          action={
            <Button onClick={() => openModal()}>
              <Plus className="w-3.5 h-3.5" />
              Add First Client
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2">
            {filtered.map((c) => (
              <Card
                key={c.id}
                onClick={() => setActiveClient(c)}
                className={`p-3.5 cursor-pointer transition-colors ${
                  activeClient?.id === c.id ? "border-[var(--primary)] bg-[var(--accent)]/40" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">{c.name}</div>
                    {c.company && (
                      <div className="text-[11px] text-[var(--text-muted)]">{c.company}</div>
                    )}
                  </div>
                  <Badge variant={c.status === "Active" ? "success" : "info"}>{c.status}</Badge>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1.5 flex items-center gap-3">
                  {c.email && <span>{c.email}</span>}
                  {c.lead_source && <span>Source: {c.lead_source}</span>}
                </div>
              </Card>
            ))}
          </div>

          {activeClient && (
            <Card className="lg:col-span-7 p-5 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border)]">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-[var(--text)]">{activeClient.name}</h2>
                    <Badge variant="info">{activeClient.status}</Badge>
                  </div>
                  {activeClient.company && (
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-1">
                      <Building2 className="w-3.5 h-3.5" />
                      {activeClient.company}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openModal(activeClient)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(activeClient)}>
                    <Trash2 className="w-3.5 h-3.5 text-red-500" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span className="truncate">{activeClient.email || "No email"}</span>
                </div>
                <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span className="truncate">{activeClient.phone || "No phone"}</span>
                </div>
                <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span className="truncate">{activeClient.website || "No website"}</span>
                </div>
              </div>

              {activeClient.notes && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Notes
                  </div>
                  <p className="text-xs text-[var(--text)] whitespace-pre-wrap bg-[var(--bg)] p-3 rounded border border-[var(--border)]">
                    {activeClient.notes}
                  </p>
                </div>
              )}

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Linked Projects ({clientProjects.length})
                </div>
                {clientProjects.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No projects linked to this client.</p>
                ) : (
                  <div className="space-y-1.5">
                    {clientProjects.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => navigate("project_detail", { projectId: p.id })}
                        className="w-full flex items-center justify-between p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] text-xs cursor-pointer"
                      >
                        <span className="font-medium">{p.name}</span>
                        <span className="text-[var(--text-muted)]">
                          {p.status} · {formatCurrency(p.agreed_value, p.currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Recorded Payments ({clientPayments.length})
                </div>
                {clientPayments.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No payments recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {clientPayments.map((pay) => (
                      <div
                        key={pay.id}
                        className="flex items-center justify-between p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
                      >
                        <span>
                          {pay.payment_type} ({pay.payment_method})
                        </span>
                        <span className="font-semibold">
                          {formatCurrency(pay.amount, pay.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Client" : "Add Client"}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Client Name *</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Company</label>
              <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Website</label>
              <Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}
              >
                {CLIENT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Lead Source</label>
            <Input
              value={form.lead_source}
              onChange={(e) => setForm({ ...form, lead_source: e.target.value })}
              placeholder="e.g. Referral, LinkedIn, Upwork, Website"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? "Save Changes" : "Create Client"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
