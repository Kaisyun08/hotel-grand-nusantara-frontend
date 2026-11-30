import React, { useState, useEffect, useMemo } from "react";
import { Printer, TrendingUp, Calendar, CheckCircle2, XCircle } from "lucide-react";

const API_BASE = "http://192.168.110.223:3000/api";

export default function AdminLaporan({
  reportPeriod: periodProp,
  setReportPeriod: setPeriodProp,
  totalRevenue: revenueProp,
  filteredReportReservations: filteredProp,
  confirmedCount: confirmedProp,
  cancelledCount: cancelledProp,
  formatRupiah,
}) {
  const [internalPeriod, setInternalPeriod] = useState("All Data");
  const [reservations, setReservations] = useState([]);
  const [payments, setPayments] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);

  const reportPeriod = periodProp !== undefined ? periodProp : internalPeriod;
  const setReportPeriod = setPeriodProp || setInternalPeriod;

  const renderRupiah =
    typeof formatRupiah === "function"
      ? formatRupiah
      : (val) => `Rp ${Number(val || 0).toLocaleString("id-ID")}`;

  // Fetch data directly from backend endpoints
  useEffect(() => {
    const fetchReportData = async () => {
      setLoading(true);
      try {
        const token = sessionStorage.getItem("token");
        const headers = {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };

        const [resReservasi, resPembayaran, resKamar] = await Promise.allSettled([
          fetch(`${API_BASE}/reservasi`, { headers }).then((r) => r.json()),
          fetch(`${API_BASE}/pembayaran`, { headers }).then((r) => r.json()),
          fetch(`${API_BASE}/kamar`, { headers }).then((r) => r.json()),
        ]);

        const extractList = (res) => {
          if (res.status !== "fulfilled") return [];
          const val = res.value;
          if (Array.isArray(val)) return val;
          if (Array.isArray(val?.data)) return val.data;
          return [];
        };

        // Sort reservations ascending by ID
        const sortedReservations = [...extractList(resReservasi)].sort(
          (a, b) => Number(a.id_reservasi || a.id) - Number(b.id_reservasi || b.id)
        );

        setReservations(sortedReservations);
        setPayments(extractList(resPembayaran));
        setRooms(extractList(resKamar));
      } catch (err) {
        console.error("Failed to fetch report data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchReportData();
  }, []);

  // Merge reservation data with room & payment info if not joined by backend
  const enrichedReservations = useMemo(() => {
    const source =
      Array.isArray(filteredProp) && filteredProp.length > 0
        ? filteredProp
        : reservations;

    return source.map((item) => {
      const matchedRoom = rooms.find(
        (r) => String(r.id_kamar || r.id) === String(item.id_kamar)
      );
      const matchedPayment = payments.find(
        (p) => String(p.id_reservasi) === String(item.id_reservasi || item.id)
      );

      return {
        ...item,
        nomor_kamar: item.nomor_kamar || matchedRoom?.nomor_kamar || "",
        nama_tipe: item.nama_tipe || matchedRoom?.nama_tipe || "",
        status_verifikasi:
          item.status_verifikasi ||
          item.status_pembayaran ||
          matchedPayment?.status_verifikasi ||
          matchedPayment?.status ||
          "pending",
      };
    });
  }, [filteredProp, reservations, rooms, payments]);

  // Filter by selected time period
  const computedFilteredReservations = useMemo(() => {
    if (Array.isArray(filteredProp) && filteredProp.length > 0) {
      return enrichedReservations;
    }

    return enrichedReservations.filter((item) => {
      if (reportPeriod === "All Data" || reportPeriod === "Semua Data") return true;

      const rawDate = item.tanggal_check_in || item.checkin || item.created_at;
      if (!rawDate) return false;

      const date = new Date(rawDate);
      if (isNaN(date.getTime())) return false;

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const itemDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const diffDays = Math.floor((today - itemDay) / (1000 * 60 * 60 * 24));

      if (reportPeriod === "Daily" || reportPeriod === "Harian") return diffDays === 0;
      if (reportPeriod === "Weekly" || reportPeriod === "Mingguan")
        return diffDays >= 0 && diffDays < 7;
      if (reportPeriod === "Monthly" || reportPeriod === "Bulanan")
        return (
          date.getMonth() === now.getMonth() &&
          date.getFullYear() === now.getFullYear()
        );
      if (reportPeriod === "Yearly" || reportPeriod === "Tahunan")
        return date.getFullYear() === now.getFullYear();

      return true;
    });
  }, [enrichedReservations, filteredProp, reportPeriod]);

  // Calculate statistics automatically
  const { totalRevenue, confirmedCount, cancelledCount } = useMemo(() => {
    const calcRevenue = computedFilteredReservations.reduce((sum, item) => {
      const verif = String(item.status_verifikasi || "").toLowerCase();
      if (verif === "verified" || verif === "lunas" || verif === "terverifikasi") {
        return sum + Number(item.total_biaya || item.total_harga || 0);
      }
      return sum;
    }, 0);

    const calcConfirmed = computedFilteredReservations.filter((item) => {
      const st = String(item.status_reservasi || item.status || "").toLowerCase();
      return [
        "confirmed",
        "dikonfirmasi",
        "check_in",
        "checked_in",
        "check_out",
        "checked_out",
        "selesai",
      ].includes(st);
    }).length;

    const calcCancelled = computedFilteredReservations.filter((item) => {
      const st = String(item.status_reservasi || item.status || "").toLowerCase();
      return ["cancelled", "canceled", "dibatalkan", "batal"].includes(st);
    }).length;

    return {
      totalRevenue: revenueProp > 0 ? revenueProp : calcRevenue,
      confirmedCount: confirmedProp > 0 ? confirmedProp : calcConfirmed,
      cancelledCount: cancelledProp > 0 ? cancelledProp : calcCancelled,
    };
  }, [computedFilteredReservations, revenueProp, confirmedProp, cancelledProp]);

  return (
    <div className="space-y-6">
      {/* HEADER & PERIOD FILTER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Hotel Report Summary</h3>
          <p className="text-xs text-slate-500">
            Summary of hotel reservations and revenue from the database.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={reportPeriod}
            onChange={(e) => setReportPeriod(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="All Data">All Data</option>
            <option value="Daily">Daily (Today)</option>
            <option value="Weekly">Weekly (Last 7 Days)</option>
            <option value="Monthly">Monthly (This Month)</option>
            <option value="Yearly">Yearly (This Year)</option>
          </select>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Printer size={15} /> Print / PDF
          </button>
        </div>
      </div>

      {/* REPORT STATISTIC CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Revenue</p>
            <div className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600">
              <TrendingUp size={16} />
            </div>
          </div>
          <h2 className="mt-2 text-xl font-bold text-emerald-600">
            {renderRupiah(totalRevenue)}
          </h2>
          <span className="text-[11px] text-slate-400">Payment status verified</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Reservations</p>
            <div className="rounded-lg bg-slate-50 p-1.5 text-slate-600">
              <Calendar size={16} />
            </div>
          </div>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">
            {computedFilteredReservations.length}
          </h2>
          <span className="text-[11px] text-slate-400">Period: {reportPeriod}</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Confirmed Reservations</p>
            <div className="rounded-lg bg-blue-50 p-1.5 text-blue-600">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <h2 className="mt-2 text-2xl font-bold text-blue-600">
            {confirmedCount}
          </h2>
          <span className="text-[11px] text-slate-400">Includes check-in and check-out</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Cancelled Reservations</p>
            <div className="rounded-lg bg-red-50 p-1.5 text-red-600">
              <XCircle size={16} />
            </div>
          </div>
          <h2 className="mt-2 text-2xl font-bold text-red-600">
            {cancelledCount}
          </h2>
          <span className="text-[11px] text-slate-400">Period: {reportPeriod}</span>
        </div>
      </div>

      {/* TRANSACTION SUMMARY TABLE */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h4 className="mb-4 text-sm font-semibold text-slate-900">
          Incoming Transaction Details
        </h4>
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">RESERVATION ID</th>
              <th className="px-4 py-3">GUEST NAME</th>
              <th className="px-4 py-3">ROOM</th>
              <th className="px-4 py-3">ROOM NO.</th>
              <th className="px-4 py-3">TOTAL AMOUNT</th>
              <th className="px-4 py-3">VERIFICATION STATUS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && computedFilteredReservations.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-4 py-6 text-center text-xs text-slate-400">
                  Loading report data from the server...
                </td>
              </tr>
            ) : computedFilteredReservations.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-4 py-6 text-center text-xs text-slate-400">
                  There are no reservation records for this period.
                </td>
              </tr>
            ) : (
              computedFilteredReservations.map((item) => {
                const resId = item.id_reservasi || item.id;
                const guest =
                  item.nama_lengkap || item.nama_tamu || `Guest #${item.id_tamu || ""}`;
                const roomType = item.nama_tipe || item.tipe_kamar || "Room";
                const roomNumber = item.nomor_kamar
                  ? item.nomor_kamar
                  : item.id_kamar
                    ? `#${item.id_kamar}`
                    : "-";
                const statusVerif =
                  item.status_verifikasi || item.status_pembayaran || "pending";

                return (
                  <tr key={resId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-blue-600">#{resId}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{guest}</td>
                    <td className="px-4 py-3 capitalize">{roomType}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{roomNumber}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {renderRupiah(item.total_biaya || item.total_harga || 0)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${["verified", "lunas", "terverifikasi"].includes(
                          String(statusVerif).toLowerCase()
                        )
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-amber-50 text-amber-600"
                          }`}
                      >
                        {statusVerif}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}