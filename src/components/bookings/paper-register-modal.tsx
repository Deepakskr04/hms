"use client";

import { useState } from "react";
import { Room } from "@prisma/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createPaperRegisterBooking,
  lookupGuestByPhone,
} from "@/actions/booking-actions";
import { toLocalDateInputString, toTwelvePM } from "@/lib/date-utils";
import { formatWingName } from "@/lib/room-utils";
import { calculateStayUnitsAndBill } from "@/lib/booking-utils";
import { toast } from "sonner";
import { BookOpen, Loader2, UserCheck } from "lucide-react";

interface PaperRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  rooms: Room[];
}

export function PaperRegisterModal({
  isOpen,
  onClose,
  rooms,
}: PaperRegisterModalProps) {
  const [todayStr] = useState(() => toLocalDateInputString(new Date()));
  const [yesterdayStr] = useState(() =>
    toLocalDateInputString(new Date(Date.now() - 24 * 60 * 60 * 1000))
  );

  const [entryMode, setEntryMode] = useState<"COMPLETED" | "ACTIVE">("COMPLETED");
  const [roomId, setRoomId] = useState<string>(rooms[0]?.id || "");
  const [stayType, setStayType] = useState<"DAILY" | "MONTHLY">("DAILY");

  const [checkInDate, setCheckInDate] = useState(yesterdayStr);
  const [checkOutDate, setCheckOutDate] = useState(todayStr);

  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [idProofType, setIdProofType] = useState("AADHAAR");
  const [idProofNo, setIdProofNo] = useState("");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [returningInfo, setReturningInfo] = useState<string | null>(null);

  const [agreedRate, setAgreedRate] = useState<number>(600);
  const [finalTotal, setFinalTotal] = useState<number>(600);
  const [amountPaid, setAmountPaid] = useState<number>(600);
  const [paymentMode, setPaymentMode] = useState<"CASH" | "UPI" | "SPLIT">("CASH");
  const [cashAmount, setCashAmount] = useState<number>(600);
  const [upiAmount, setUpiAmount] = useState<number>(0);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const availableRooms = rooms.filter((r) => r.status === "AVAILABLE");
  const selectableRooms = entryMode === "ACTIVE" ? availableRooms : rooms;

  const recalculateEstimates = (
    nextRate: number,
    nextIn: string,
    nextOut: string,
    nextStayType: "DAILY" | "MONTHLY",
    nextMode: "COMPLETED" | "ACTIVE"
  ) => {
    if (nextMode === "COMPLETED" && nextIn && nextOut) {
      const inD = toTwelvePM(nextIn);
      const outD = toTwelvePM(nextOut);
      if (outD > inD) {
        const metrics = calculateStayUnitsAndBill(
          { checkIn: inD, agreedRate: nextRate, stayType: nextStayType },
          outD
        );
        setFinalTotal(metrics.calculatedTotal);
        setAmountPaid(metrics.calculatedTotal);
        if (paymentMode === "CASH") {
          setCashAmount(metrics.calculatedTotal);
          setUpiAmount(0);
        } else if (paymentMode === "UPI") {
          setUpiAmount(metrics.calculatedTotal);
          setCashAmount(0);
        } else {
          setCashAmount(Math.round(metrics.calculatedTotal / 2));
          setUpiAmount(metrics.calculatedTotal - Math.round(metrics.calculatedTotal / 2));
        }
        return;
      }
    }
    setFinalTotal(nextRate);
    setAmountPaid(nextRate);
    if (paymentMode === "CASH") {
      setCashAmount(nextRate);
      setUpiAmount(0);
    } else if (paymentMode === "UPI") {
      setUpiAmount(nextRate);
      setCashAmount(0);
    } else {
      setCashAmount(Math.round(nextRate / 2));
      setUpiAmount(nextRate - Math.round(nextRate / 2));
    }
  };

  const handleRoomChange = (nextRoomId: string) => {
    setRoomId(nextRoomId);
    const r = rooms.find((item) => item.id === nextRoomId);
    if (r) {
      const hint =
        stayType === "MONTHLY"
          ? r.roomNumber === "103"
            ? 5000
            : r.defaultHintPrice
            ? r.defaultHintPrice * 15
            : 6000
          : r.defaultHintPrice || 600;
      setAgreedRate(hint);
      recalculateEstimates(hint, checkInDate, checkOutDate, stayType, entryMode);
    }
  };

  const handlePhoneBlur = async () => {
    if (!phone || phone.trim().length < 10) return;
    setIsLookingUp(true);
    try {
      const existing = await lookupGuestByPhone(phone.trim());
      if (existing) {
        setFullName(existing.fullName);
        setIdProofType(existing.idProofType);
        setIdProofNo(existing.idProofNo);
        setReturningInfo(`Returning guest (${existing.bookings.length} past stays)`);
      } else {
        setReturningInfo(null);
      }
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleAmountPaidChange = (amt: number) => {
    const val = Math.max(0, amt);
    setAmountPaid(val);
    if (paymentMode === "CASH") {
      setCashAmount(val);
      setUpiAmount(0);
    } else if (paymentMode === "UPI") {
      setUpiAmount(val);
      setCashAmount(0);
    } else {
      setCashAmount(Math.round(val / 2));
      setUpiAmount(val - Math.round(val / 2));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const targetRoomId = roomId || selectableRooms[0]?.id;
    if (!targetRoomId) {
      toast.error("Please select a room.");
      return;
    }

    if (!fullName.trim() || !phone.trim()) {
      toast.error("Guest name and 10-digit phone number are required.");
      return;
    }

    if (entryMode === "COMPLETED" && (!checkOutDate || checkOutDate <= checkInDate)) {
      toast.error("Check-out date must be after check-in date for completed register entries.");
      return;
    }

    if (paymentMode === "SPLIT" && amountPaid > 0 && cashAmount + upiAmount !== amountPaid) {
      toast.error("Split cash + UPI must equal total amount paid.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createPaperRegisterBooking({
        roomId: targetRoomId,
        fullName: fullName.trim(),
        phone: phone.trim(),
        idProofType,
        idProofNo: idProofNo || "ON_FILE",
        stayType,
        entryMode,
        checkInDate,
        checkOutDate: entryMode === "COMPLETED" ? checkOutDate : checkOutDate || null,
        agreedRate,
        finalTotal: entryMode === "COMPLETED" ? finalTotal : undefined,
        amountPaid,
        paymentMode,
        cashAmount: paymentMode === "UPI" ? 0 : cashAmount,
        upiAmount: paymentMode === "CASH" ? 0 : upiAmount,
        bookingNotes: notes || "Paper register entry",
      });

      if (res.success) {
        toast.success(res.message || "Paper register entry saved.");
        setPhone("");
        setFullName("");
        setIdProofNo("");
        setNotes("");
        setReturningInfo(null);
        onClose();
      } else {
        toast.error(res.error || "Failed to save entry");
      }
    } catch {
      toast.error("Error saving entry");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-lg font-bold flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            Paper Register / Backdate Entry
          </DialogTitle>
          <DialogDescription className="text-xs">
            Enter past completed stays from your paper register or backdate a currently active stay.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {/* Entry Mode Toggle */}
          <div className="grid grid-cols-2 gap-2 bg-muted/40 p-1.5 rounded-lg border">
            <button
              type="button"
              onClick={() => {
                setEntryMode("COMPLETED");
                recalculateEstimates(agreedRate, checkInDate, checkOutDate, stayType, "COMPLETED");
              }}
              className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-all ${
                entryMode === "COMPLETED"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-accent"
              }`}
            >
              Past Stay (Completed)
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryMode("ACTIVE");
                if (availableRooms[0]) setRoomId(availableRooms[0].id);
              }}
              className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-all ${
                entryMode === "ACTIVE"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-muted-foreground hover:bg-accent"
              }`}
            >
              Still Staying (Backdated)
            </button>
          </div>

          {/* Room & Stay Type */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Room *</label>
              <select
                value={roomId || selectableRooms[0]?.id || ""}
                onChange={(e) => handleRoomChange(e.target.value)}
                className="w-full h-9 text-xs bg-background border rounded px-2"
                required
              >
                {selectableRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Room {r.roomNumber} ({formatWingName(r.wing)})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Stay Type</label>
              <select
                value={stayType}
                onChange={(e) => {
                  const next = e.target.value as "DAILY" | "MONTHLY";
                  setStayType(next);
                  recalculateEstimates(agreedRate, checkInDate, checkOutDate, next, entryMode);
                }}
                className="w-full h-9 text-xs bg-background border rounded px-2"
              >
                <option value="DAILY">Daily Stay</option>
                <option value="MONTHLY">Monthly Stay</option>
              </select>
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Check-In Date (12 PM) *</label>
              <Input
                type="date"
                value={checkInDate}
                max={todayStr}
                onChange={(e) => {
                  setCheckInDate(e.target.value);
                  recalculateEstimates(agreedRate, e.target.value, checkOutDate, stayType, entryMode);
                }}
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">
                {entryMode === "COMPLETED" ? "Check-Out Date (12 PM) *" : "Expected Out (Optional)"}
              </label>
              <Input
                type="date"
                value={checkOutDate}
                onChange={(e) => {
                  setCheckOutDate(e.target.value);
                  recalculateEstimates(agreedRate, checkInDate, e.target.value, stayType, entryMode);
                }}
                required={entryMode === "COMPLETED"}
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Guest Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold flex items-center justify-between">
                <span>Phone Number *</span>
                {isLookingUp && <Loader2 className="h-3 w-3 animate-spin" />}
              </label>
              <Input
                type="tel"
                placeholder="10-digit mobile"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={handlePhoneBlur}
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Guest Full Name *</label>
              <Input
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
          </div>

          {returningInfo && (
            <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded p-2 flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5" />
              <span>{returningInfo} — ID details auto-filled</span>
            </div>
          )}

          {/* ID Details */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold">ID Type</label>
              <select
                value={idProofType}
                onChange={(e) => setIdProofType(e.target.value)}
                className="w-full h-9 text-xs bg-background border rounded px-2"
              >
                <option value="AADHAAR">Aadhaar</option>
                <option value="DRIVING_LICENSE">Driving License</option>
                <option value="VOTER_ID">Voter ID</option>
                <option value="PAN">PAN Card</option>
                <option value="PASSPORT">Passport</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">ID Number (Optional)</label>
              <Input
                placeholder="Last 4 digits / ID No"
                value={idProofNo}
                onChange={(e) => setIdProofNo(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Financials */}
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">
                Rate ({stayType === "DAILY" ? "/day" : "/mo"}) *
              </label>
              <Input
                type="number"
                min={1}
                value={agreedRate}
                onChange={(e) => {
                  const r = parseInt(e.target.value) || 0;
                  setAgreedRate(r);
                  recalculateEstimates(r, checkInDate, checkOutDate, stayType, entryMode);
                }}
                required
                className="h-9 text-xs font-bold"
              />
            </div>

            {entryMode === "COMPLETED" && (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Final Bill (₹) *</label>
                <Input
                  type="number"
                  min={0}
                  value={finalTotal}
                  onChange={(e) => setFinalTotal(parseInt(e.target.value) || 0)}
                  required
                  className="h-9 text-xs font-bold"
                />
              </div>
            )}

            <div className={`space-y-1 ${entryMode === "ACTIVE" ? "col-span-2" : ""}`}>
              <label className="text-[11px] font-semibold">
                {entryMode === "COMPLETED" ? "Paid (₹) *" : "Advance Paid (₹)"}
              </label>
              <Input
                type="number"
                min={0}
                value={amountPaid}
                onChange={(e) => handleAmountPaidChange(parseInt(e.target.value) || 0)}
                className="h-9 text-xs font-bold text-primary"
              />
            </div>
          </div>

          {/* Payment Mode */}
          <div className="bg-primary/5 border rounded-lg p-2.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-muted-foreground">Payment Mode:</span>
              <span className="text-primary font-bold">₹{amountPaid}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(["CASH", "UPI", "SPLIT"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setPaymentMode(mode);
                    if (mode === "CASH") {
                      setCashAmount(amountPaid);
                      setUpiAmount(0);
                    } else if (mode === "UPI") {
                      setUpiAmount(amountPaid);
                      setCashAmount(0);
                    } else {
                      setCashAmount(Math.round(amountPaid / 2));
                      setUpiAmount(amountPaid - Math.round(amountPaid / 2));
                    }
                  }}
                  className={`py-1 text-xs font-semibold rounded border ${
                    paymentMode === mode
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {paymentMode === "SPLIT" && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Input
                  type="number"
                  placeholder="Cash ₹"
                  value={cashAmount}
                  onChange={(e) => {
                    const c = parseInt(e.target.value) || 0;
                    setCashAmount(c);
                    setUpiAmount(Math.max(0, amountPaid - c));
                  }}
                  className="h-8 text-xs"
                />
                <Input
                  type="number"
                  placeholder="UPI ₹"
                  value={upiAmount}
                  onChange={(e) => {
                    const u = parseInt(e.target.value) || 0;
                    setUpiAmount(u);
                    setCashAmount(Math.max(0, amountPaid - u));
                  }}
                  className="h-8 text-xs"
                />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">Register Page / Notes (Optional)</label>
            <Input
              placeholder="e.g. Register page #42, settled on checkout"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  Saving...
                </>
              ) : (
                "Save Register Entry"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
