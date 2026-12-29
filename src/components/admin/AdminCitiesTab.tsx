"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { Country } from "@/types";
import { getAuthHeaders } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
import type { AdminCity } from "@/lib/citiesSchema";
import { ExcelImportExport } from "@/components/admin/ExcelImportExport";
import { IMPORT_SPECS, toImportRefs } from "@/lib/excelImport/specs";

const inputClass =
  "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-xs text-ink-900 placeholder-ink-400 focus:border-[#1D5A6C] focus:outline-none focus:ring-1 focus:ring-[#1D5A6C]";
const labelClass = "block text-xs font-bold text-ink-700 mb-1";
const hintClass = "mt-1 text-[10px] text-ink-500";

// Form fields as typed; empty string = not set
interface CityForm {
  countryId: string;
  name: string;
  stateRegion: string;
  monthlyAccommodationCost: string;
  monthlyFoodGroceriesCost: string;
  monthlyPublicTransportCost: string;
  miscellaneous: string;
  costBufferPercentage: string;
  avgLivingCostINR: string;
  overview: string;
  imageUrl: string;
  isActive: boolean;
}

const COST_FIELDS: { key: keyof CityForm; label: string }[] = [
  { key: "monthlyAccommodationCost", label: "Accommodation (₹ / month)" },
  { key: "monthlyFoodGroceriesCost", label: "Food & Groceries (₹ / month)" },
  { key: "monthlyPublicTransportCost", label: "Public Transport (₹ / month)" },
  { key: "miscellaneous", label: "Miscellaneous (₹ / month)" },
];

const emptyForm = (countryId = ""): CityForm => ({
  countryId,
  name: "",
  stateRegion: "",
  monthlyAccommodationCost: "",
  monthlyFoodGroceriesCost: "",
  monthlyPublicTransportCost: "",
  miscellaneous: "",
  costBufferPercentage: "",
  avgLivingCostINR: "",
  overview: "",
  imageUrl: "",
  isActive: true,
});

const str = (v: number | string | null) => (v === null ? "" : String(v));

const toForm = (c: AdminCity): CityForm => ({
  countryId: c.countryId,
  name: c.name,
  stateRegion: c.stateRegion ?? "",
  monthlyAccommodationCost: str(c.monthlyAccommodationCost),
  monthlyFoodGroceriesCost: str(c.monthlyFoodGroceriesCost),
  monthlyPublicTransportCost: str(c.monthlyPublicTransportCost),
  miscellaneous: str(c.miscellaneous),
  costBufferPercentage: str(c.costBufferPercentage),
  avgLivingCostINR: c.avgLivingCostINR ?? "",
  overview: c.overview ?? "",
  imageUrl: c.imageUrl ?? "",
  isActive: c.isActive,
});

const num = (v: string) => (v.trim() === "" ? null : Number(v));

// Every field is sent, so an emptied field is cleared
const toBody = (f: CityForm, id: string | null) => ({
  ...(id ? { id } : {}),
  countryId: f.countryId,
  name: f.name,
  stateRegion: f.stateRegion || null,
  monthlyAccommodationCost: num(f.monthlyAccommodationCost),
  monthlyFoodGroceriesCost: num(f.monthlyFoodGroceriesCost),
  monthlyPublicTransportCost: num(f.monthlyPublicTransportCost),
  miscellaneous: num(f.miscellaneous),
  costBufferPercentage: num(f.costBufferPercentage),
  avgLivingCostINR: f.avgLivingCostINR || null,
  overview: f.overview || null,
  imageUrl: f.imageUrl || null,
  isActive: f.isActive,
});

/** Monthly total before the buffer; null when no cost is set */
const monthlyTotal = (c: AdminCity) => {
  const parts = [
    c.monthlyAccommodationCost,
    c.monthlyFoodGroceriesCost,
    c.monthlyPublicTransportCost,
    c.miscellaneous,
  ].filter((v): v is number => v !== null);
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
};

/**
 * Cities universities are in, with the monthly living costs the cost and
 * ROI tools use. Cities are never deleted (universities point at them);
 * set one inactive instead.
 */
export function AdminCitiesTab({ countriesList }: { countriesList: Country[] }) {
  const [cities, setCities] = useState<AdminCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [countryFilter, setCountryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  // null = closed; editingId null with a form open = adding
  const [form, setForm] = useState<CityForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchCities = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/cities", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success) setCities(data.cities);
      else setStatusMessage({ type: "error", text: data.error });
    } catch {
      setStatusMessage({ type: "error", text: "Failed to load cities" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCities();
  }, [fetchCities]);

  const countryName = useCallback(
    (id: string) => countriesList.find((c) => c.id === id)?.name ?? id,
    [countriesList],
  );

  const sortedCountries = useMemo(
    () => [...countriesList].sort((a, b) => a.name.localeCompare(b.name)),
    [countriesList],
  );

  const importRefs = useMemo(() => toImportRefs({ countries: countriesList }), [countriesList]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cities.filter(
      (c) =>
        (!countryFilter || c.countryId === countryFilter) &&
        (!q ||
          c.name.toLowerCase().includes(q) ||
          c.id.includes(q) ||
          (c.stateRegion ?? "").toLowerCase().includes(q)),
    );
  }, [cities, countryFilter, search]);

  const missingCosts = cities.filter((c) => c.isActive && monthlyTotal(c) === null).length;

  const updateForm = <K extends keyof CityForm>(key: K, value: CityForm[K]) =>
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const closeForm = () => {
    setForm(null);
    setEditingId(null);
    setFormError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch("/api/admin/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
        body: JSON.stringify(toBody(form, editingId)),
      });
      const data = await res.json();
      if (!data.success) {
        setFormError(data.error);
        return;
      }
      const saved: AdminCity = data.city;
      setCities((prev) =>
        [...prev.filter((c) => c.id !== saved.id), saved].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
      setStatusMessage({
        type: "success",
        text: editingId
          ? `${saved.name} updated.`
          : data.created
            ? `${saved.name} added.`
            : `${saved.name} already existed in ${countryName(saved.countryId)}, so it was updated.`,
      });
      closeForm();
    } catch {
      setFormError("Failed to save city");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-xs font-semibold ${
            statusMessage.type === "success"
              ? "border-sage-200 bg-sage-50 text-sage-800"
              : "border-copper-200 bg-copper-50 text-copper-700"
          }`}
        >
          <div className="flex items-start gap-2">
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-ink-400 hover:text-ink-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-100 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amethyst-50 text-amethyst-700">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink-900">Cities & Living Costs</h3>
              <p className="text-[11px] text-ink-500">
                Cities universities are in. Their monthly costs feed the cost
                and ROI calculators.
                {missingCosts > 0 && (
                  <strong className="text-gold-700">
                    {" "}
                    {missingCosts} active {missingCosts === 1 ? "city has" : "cities have"} no
                    living costs yet.
                  </strong>
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExcelImportExport
              spec={IMPORT_SPECS.cities}
              refs={importRefs}
              onImported={fetchCities}
            />
            <button
              onClick={() => {
                setEditingId(null);
                setFormError(null);
                setForm(emptyForm(countryFilter));
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add City
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className={`${inputClass} sm:w-60`}
            aria-label="Filter by country"
          >
            <option value="">All countries ({cities.length})</option>
            {sortedCountries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search city, ID or region…"
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading cities…
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-200 bg-ink-50 py-12 text-center text-xs text-ink-500">
            No cities found.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-ink-200">
            <table className="w-full text-xs">
              <thead className="bg-ink-50 text-ink-500">
                <tr>
                  <th className="px-3.5 py-2.5 text-left font-bold">City</th>
                  <th className="px-3.5 py-2.5 text-left font-bold">Country</th>
                  <th className="px-3.5 py-2.5 text-right font-bold">Accommodation</th>
                  <th className="px-3.5 py-2.5 text-right font-bold">Food</th>
                  <th className="px-3.5 py-2.5 text-right font-bold">Transport</th>
                  <th className="px-3.5 py-2.5 text-right font-bold">Misc.</th>
                  <th className="px-3.5 py-2.5 text-right font-bold">Total / month</th>
                  <th className="px-3.5 py-2.5 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {visible.map((c) => {
                  const total = monthlyTotal(c);
                  const money = (v: number | null) => (v === null ? "—" : formatCurrency(v));
                  return (
                    <tr key={c.id} className={c.isActive ? "" : "opacity-50"}>
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-ink-900">{c.name}</div>
                        <div className="text-[11px] text-ink-500">
                          {[c.stateRegion, `ID: ${c.id}`, c.isActive ? "" : "Inactive"]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 text-ink-700">{countryName(c.countryId)}</td>
                      <td className="px-3.5 py-3 text-right">{money(c.monthlyAccommodationCost)}</td>
                      <td className="px-3.5 py-3 text-right">{money(c.monthlyFoodGroceriesCost)}</td>
                      <td className="px-3.5 py-3 text-right">{money(c.monthlyPublicTransportCost)}</td>
                      <td className="px-3.5 py-3 text-right">{money(c.miscellaneous)}</td>
                      <td className="px-3.5 py-3 text-right font-semibold text-ink-900 whitespace-nowrap">
                        {total === null ? (
                          <span className="text-gold-700">Not set</span>
                        ) : (
                          <>
                            {formatCurrency(total)}
                            {c.costBufferPercentage !== null && (
                              <span className="block text-[10px] font-normal text-ink-500">
                                + {c.costBufferPercentage}% buffer
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex justify-end">
                          <button
                            onClick={() => {
                              setEditingId(c.id);
                              setFormError(null);
                              setForm(toForm(c));
                            }}
                            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-[#1D5A6C] cursor-pointer"
                            aria-label={`Edit ${c.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60 p-4"
          onClick={() => !saving && closeForm()}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-ink-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ink-100 pb-4 mb-5">
              <h3 className="text-sm font-bold text-ink-900">
                {editingId ? `Edit City · ${editingId}` : "Add City"}
              </h3>
              <button
                type="button"
                onClick={closeForm}
                className="text-ink-400 hover:text-ink-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>
                  Country <span className="text-copper-500">*</span>
                </label>
                <select
                  required
                  value={form.countryId}
                  onChange={(e) => updateForm("countryId", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select…</option>
                  {sortedCountries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  City Name <span className="text-copper-500">*</span>
                </label>
                <input
                  required
                  maxLength={128}
                  value={form.name}
                  onChange={(e) => updateForm("name", e.target.value)}
                  placeholder="e.g. Munich"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>State / Region</label>
                <input
                  maxLength={128}
                  value={form.stateRegion}
                  onChange={(e) => updateForm("stateRegion", e.target.value)}
                  className={inputClass}
                />
              </div>
              {COST_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className={labelClass}>{f.label}</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form[f.key] as string}
                    onChange={(e) => updateForm(f.key, e.target.value)}
                    className={inputClass}
                  />
                </div>
              ))}
              <div>
                <label className={labelClass}>Emergency Buffer (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={form.costBufferPercentage}
                  onChange={(e) => updateForm("costBufferPercentage", e.target.value)}
                  className={inputClass}
                />
                <p className={hintClass}>Extra % added on top of living costs.</p>
              </div>
              <div>
                <label className={labelClass}>Average Living Cost (text)</label>
                <input
                  maxLength={64}
                  value={form.avgLivingCostINR}
                  onChange={(e) => updateForm("avgLivingCostINR", e.target.value)}
                  placeholder="e.g. ₹85,000 - ₹95,000 / month"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Image URL</label>
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => updateForm("imageUrl", e.target.value)}
                  placeholder="https://…"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Overview</label>
                <textarea
                  rows={3}
                  maxLength={5000}
                  value={form.overview}
                  onChange={(e) => updateForm("overview", e.target.value)}
                  className={inputClass}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-ink-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => updateForm("isActive", e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#1D5A6C]"
                />
                Active (offered in the cost tools)
              </label>
            </div>

            {formError && (
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-copper-50 p-3 text-xs font-semibold text-copper-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {formError}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-ink-100 pt-4">
              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl border border-ink-200 px-4 py-2.5 text-xs font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingId ? "Save Changes" : "Add City"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
