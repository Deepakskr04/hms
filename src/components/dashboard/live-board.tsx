"use client";

import { useState } from "react";
import { Room, Booking, Guest, HotelIssue, BookingPayment } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { CheckInModal } from "./check-in-modal";
import { OccupiedModal } from "./occupied-modal";
import { RoomStatusModal } from "./room-status-modal";
import { markRoomCleaned } from "@/actions/room-actions";
import { calculateStayUnitsAndBill } from "@/lib/booking-utils";
import { isLockedRoomMode } from "@/lib/room-utils";
import { toast } from "sonner";
import {
  Wind,
  Lock,
  User,
  IndianRupee,
  BedDouble,
  LogOut,
  X,
  TrendingUp,
  TrendingDown,
  Layers,
  Wallet,
  Sparkles,
  CheckCircle2,
  Wrench,
  Loader2,
} from "lucide-react";

type RoomWithRelations = Room & {
  bookings: (Booking & { guest: Guest; payments?: BookingPayment[] })[];
  issues: HotelIssue[];
};

interface DashboardKPIs {
  occupiedCount: number;
  totalBookable: number;
  todayCheckoutsCount: number;
  grossRevenue: number;
  cashRevenue: number;
  upiRevenue: number;
  totalExpenses: number;
  netProfit: number;
  cashInHand: number;
  pendingRunningBalance: number;
  allStandardDailyOccupied: boolean;
}

interface LiveBoardProps {
  rooms: RoomWithRelations[];
  kpis: DashboardKPIs;
}

export function LiveBoard({ rooms, kpis }: LiveBoardProps) {
  // Modal states
  const [selectedForCheckIn, setSelectedForCheckIn] = useState<RoomWithRelations | null>(null);
  const [selectedForOccupied, setSelectedForOccupied] = useState<RoomWithRelations | null>(null);
  const [statusModalRoom, setStatusModalRoom] = useState<RoomWithRelations | null>(null);
  const [statusModalMode, setStatusModalMode] = useState<"AUTO" | "MAINTENANCE_CREATE">("AUTO");
  const [cleaningRoomId, setCleaningRoomId] = useState<string | null>(null);

  // Multi-toggle filter pills
  const [filterAvailableOnly, setFilterAvailableOnly] = useState(false);
  const [filterAttachedBath, setFilterAttachedBath] = useState(false);
  const [filterAC, setFilterAC] = useState(false);
  const [filterFanCooler, setFilterFanCooler] = useState(false);
  const [filterBetterBed, setFilterBetterBed] = useState(false);
  const [filterDoubleBed, setFilterDoubleBed] = useState(false);
  const [filterTv, setFilterTv] = useState(false);
  const [filterKitchen, setFilterKitchen] = useState(false);

  const hasActiveFilters =
    filterAvailableOnly ||
    filterAttachedBath ||
    filterAC ||
    filterFanCooler ||
    filterBetterBed ||
    filterDoubleBed ||
    filterTv ||
    filterKitchen;

  const clearFilters = () => {
    setFilterAvailableOnly(false);
    setFilterAttachedBath(false);
    setFilterAC(false);
    setFilterFanCooler(false);
    setFilterBetterBed(false);
    setFilterDoubleBed(false);
    setFilterTv(false);
    setFilterKitchen(false);
  };

  // Filter evaluation
  const filteredRooms = rooms.filter((r) => {
    if (filterAvailableOnly && r.status !== "AVAILABLE") return false;
    if (filterAttachedBath && !r.isAttached) return false;
    if (filterAC && r.cooling !== "AC") return false;
    if (filterFanCooler && r.cooling !== "FAN_COOLER") return false;
    if (filterBetterBed && r.bedType !== "BETTER_BED") return false;
    if (filterDoubleBed && r.bedType !== "DOUBLE_BED") return false;
    if (filterTv && !r.hasTv) return false;
    if (filterKitchen && !r.hasKitchen) return false;
    return true;
  });

  // Group rooms into Floors + Unavailable category for locked rooms
  const groundFloorRooms = filteredRooms.filter(
    (r) => r.wing === "GROUND_FLOOR" && !isLockedRoomMode(r.mode)
  );
  const firstFloorRooms = filteredRooms.filter(
    (r) => r.wing === "FIRST_FLOOR" && !isLockedRoomMode(r.mode)
  );
  const secondFloorRooms = filteredRooms.filter(
    (r) => r.wing === "NEW_SIDE_1F" && !isLockedRoomMode(r.mode)
  );
  const unavailableRooms = filteredRooms.filter((r) => isLockedRoomMode(r.mode));

  const openStatusModal = (
    room: RoomWithRelations,
    mode: "AUTO" | "MAINTENANCE_CREATE" = "AUTO"
  ) => {
    setStatusModalMode(mode);
    setStatusModalRoom(room);
  };

  const handleQuickClean = async (room: RoomWithRelations) => {
    setCleaningRoomId(room.id);
    try {
      const res = await markRoomCleaned(room.id);
      if (res.success) {
        toast.success(`Room ${room.roomNumber} is now Clean & Available!`);
      } else {
        toast.error(res.error || "Failed to update room");
      }
    } finally {
      setCleaningRoomId(null);
    }
  };

  const handleRoomClick = (room: RoomWithRelations) => {
    if (isLockedRoomMode(room.mode)) {
      toast.info(`Room ${room.roomNumber} is locked (${room.mode}) under Unavailable.`);
      return;
    }

    if (room.status === "OCCUPIED") {
      setSelectedForOccupied(room);
    } else if (room.status === "AVAILABLE") {
      setSelectedForCheckIn(room);
    } else if (room.status === "NEEDS_CLEANING" || room.status === "MAINTENANCE") {
      openStatusModal(room, "AUTO");
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. TOP KPI STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {/* Occupied */}
        <div className="bg-card border rounded-xl p-3 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Occupancy</span>
            <BedDouble className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-bold tracking-tight">
              {kpis.occupiedCount}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / {kpis.totalBookable}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Active daily & monthly
            </span>
          </div>
        </div>

        {/* Today's 12 PM Check-Outs */}
        <div className="bg-card border rounded-xl p-3 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Due Check-Outs</span>
            <LogOut className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400">
              {kpis.todayCheckoutsCount}
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Fixed 12:00 PM due
            </span>
          </div>
        </div>

        {/* Month Cash Flow */}
        <div className="bg-card border rounded-xl p-3 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Month Revenue</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
              ₹{kpis.grossRevenue.toLocaleString("en-IN")}
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Collected payments
            </span>
          </div>
        </div>

        {/* Expenses */}
        <div className="bg-card border rounded-xl p-3 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Month Expenses</span>
            <TrendingDown className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400">
              ₹{kpis.totalExpenses.toLocaleString("en-IN")}
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Logged costs
            </span>
          </div>
        </div>

        {/* Net Profit */}
        <div className="bg-card border rounded-xl p-3 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Net Profit</span>
            <IndianRupee className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-bold tracking-tight text-primary">
              ₹{kpis.netProfit.toLocaleString("en-IN")}
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Inflow minus costs
            </span>
          </div>
        </div>

        {/* Pending Running Balances */}
        <div className="bg-card border rounded-xl p-3 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Pending Dues</span>
            <Wallet className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400">
              ₹{kpis.pendingRunningBalance.toLocaleString("en-IN")}
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Accrued active balances
            </span>
          </div>
        </div>
      </div>

      {/* 2. QUICK AMENITY FILTER BAR */}
      <div className="bg-card border rounded-xl p-3 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5" /> Quick Filters
          </span>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
            >
              <X className="h-3 w-3" /> Clear Filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <FilterPill
            label="Available Only"
            active={filterAvailableOnly}
            onClick={() => setFilterAvailableOnly(!filterAvailableOnly)}
          />
          <FilterPill
            label="Attached Bath"
            active={filterAttachedBath}
            onClick={() => setFilterAttachedBath(!filterAttachedBath)}
          />
          <FilterPill
            label="AC"
            active={filterAC}
            onClick={() => setFilterAC(!filterAC)}
          />
          <FilterPill
            label="Fan + Cooler"
            active={filterFanCooler}
            onClick={() => setFilterFanCooler(!filterFanCooler)}
          />
          <FilterPill
            label="Better Bed"
            active={filterBetterBed}
            onClick={() => setFilterBetterBed(!filterBetterBed)}
          />
          <FilterPill
            label="Double Bed"
            active={filterDoubleBed}
            onClick={() => setFilterDoubleBed(!filterDoubleBed)}
          />
          <FilterPill
            label="TV"
            active={filterTv}
            onClick={() => setFilterTv(!filterTv)}
          />
          <FilterPill
            label="Kitchen"
            active={filterKitchen}
            onClick={() => setFilterKitchen(!filterKitchen)}
          />
        </div>
      </div>

      {/* 3. FLOOR-WISE ROOM GRID + UNAVAILABLE CATEGORY */}
      <div className="space-y-6">
        {/* Ground Floor */}
        <WingSection
          title="Ground Floor"
          subtitle="4 Rooms (Standard, Kitchen Suite & Standby)"
          rooms={groundFloorRooms}
          onRoomClick={handleRoomClick}
          onQuickClean={handleQuickClean}
          onOpenStatusModal={(r) => openStatusModal(r, "AUTO")}
          cleaningRoomId={cleaningRoomId}
          allStandardOccupied={kpis.allStandardDailyOccupied}
        />

        {/* 1st Floor */}
        <WingSection
          title="1st Floor"
          subtitle="8 Rooms (AC & Fan Rooms)"
          rooms={firstFloorRooms}
          onRoomClick={handleRoomClick}
          onQuickClean={handleQuickClean}
          onOpenStatusModal={(r) => openStatusModal(r, "AUTO")}
          cleaningRoomId={cleaningRoomId}
          allStandardOccupied={kpis.allStandardDailyOccupied}
        />

        {/* 2nd Floor (Renamed from New Side 1st Floor) */}
        <WingSection
          title="2nd Floor"
          subtitle="3 Rooms (Suites with Balcony / Kitchen)"
          rooms={secondFloorRooms}
          onRoomClick={handleRoomClick}
          onQuickClean={handleQuickClean}
          onOpenStatusModal={(r) => openStatusModal(r, "AUTO")}
          cleaningRoomId={cleaningRoomId}
          allStandardOccupied={kpis.allStandardDailyOccupied}
        />

        {/* Unavailable (Locked Rooms Category) */}
        <WingSection
          title="Unavailable"
          subtitle="2 Rooms (Personal & Store Room — Locked)"
          rooms={unavailableRooms}
          onRoomClick={handleRoomClick}
          onQuickClean={handleQuickClean}
          onOpenStatusModal={(r) => openStatusModal(r, "AUTO")}
          cleaningRoomId={cleaningRoomId}
          allStandardOccupied={kpis.allStandardDailyOccupied}
          isUnavailableSection
        />
      </div>

      {/* Modals */}
      <CheckInModal
        room={selectedForCheckIn}
        isOpen={Boolean(selectedForCheckIn)}
        onClose={() => setSelectedForCheckIn(null)}
        onSwitchToStatusActions={() => {
          if (selectedForCheckIn) {
            const target = selectedForCheckIn;
            setSelectedForCheckIn(null);
            openStatusModal(target, "AUTO");
          }
        }}
        allStandardOccupied={kpis.allStandardDailyOccupied}
      />

      <OccupiedModal
        room={selectedForOccupied}
        allRooms={rooms}
        isOpen={Boolean(selectedForOccupied)}
        onClose={() => setSelectedForOccupied(null)}
        onReportMaintenance={() => {
          if (selectedForOccupied) {
            const target = selectedForOccupied;
            setSelectedForOccupied(null);
            openStatusModal(target, "MAINTENANCE_CREATE");
          }
        }}
      />

      <RoomStatusModal
        room={statusModalRoom}
        isOpen={Boolean(statusModalRoom)}
        onClose={() => setStatusModalRoom(null)}
        initialMode={statusModalMode}
      />
    </div>
  );
}

function FilterPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-2.5 py-1 rounded-full border transition-all ${
        active
          ? "bg-primary text-primary-foreground border-primary font-semibold shadow-xs"
          : "bg-background text-muted-foreground hover:bg-accent border-muted-foreground/20"
      }`}
    >
      {label}
    </button>
  );
}

function WingSection({
  title,
  subtitle,
  rooms,
  onRoomClick,
  onQuickClean,
  onOpenStatusModal,
  cleaningRoomId,
  allStandardOccupied,
  isUnavailableSection = false,
}: {
  title: string;
  subtitle: string;
  rooms: RoomWithRelations[];
  onRoomClick: (room: RoomWithRelations) => void;
  onQuickClean: (room: RoomWithRelations) => void;
  onOpenStatusModal: (room: RoomWithRelations) => void;
  cleaningRoomId: string | null;
  allStandardOccupied: boolean;
  isUnavailableSection?: boolean;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between border-b pb-1.5">
        <div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <span className="text-xs font-semibold text-muted-foreground">
          {isUnavailableSection
            ? `${rooms.length} Locked`
            : `${rooms.filter((r) => r.status === "AVAILABLE").length} Available`}
        </span>
      </div>

      {rooms.length === 0 ? (
        <div className="py-6 text-center text-xs text-muted-foreground bg-muted/20 rounded-xl border border-dashed">
          No rooms match the selected filters in this section.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {rooms.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              onClick={() => onRoomClick(room)}
              onQuickClean={() => onQuickClean(room)}
              onOpenStatusModal={() => onOpenStatusModal(room)}
              isCleaning={cleaningRoomId === room.id}
              allStandardOccupied={allStandardOccupied}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RoomCard({
  room,
  onClick,
  onQuickClean,
  onOpenStatusModal,
  isCleaning,
  allStandardOccupied,
}: {
  room: RoomWithRelations;
  onClick: () => void;
  onQuickClean: () => void;
  onOpenStatusModal: () => void;
  isCleaning: boolean;
  allStandardOccupied: boolean;
}) {
  const isLocked = isLockedRoomMode(room.mode);
  const isStandby = room.mode === "STANDBY";
  const activeBooking = room.bookings?.[0];
  const guest = activeBooking?.guest;

  const metrics = activeBooking ? calculateStayUnitsAndBill(activeBooking, new Date()) : null;

  let statusBadge = "bg-emerald-600 text-white";
  let statusText = "Available";
  let borderColor = "border-emerald-500/30 hover:border-emerald-500";
  let bgGradient = "bg-card";

  if (isLocked) {
    statusBadge = "bg-zinc-700 text-white";
    statusText = room.mode === "PERSONAL" ? "Personal" : "Store Room";
    borderColor = "border-border opacity-75";
  } else if (room.status === "OCCUPIED") {
    statusBadge = "bg-rose-600 text-white";
    statusText = "Occupied";
    borderColor = "border-rose-500/30 hover:border-rose-500";
    bgGradient = "bg-rose-500/[0.03]";
  } else if (room.status === "NEEDS_CLEANING") {
    statusBadge = "bg-amber-600 text-white";
    statusText = "Needs Cleaning";
    borderColor = "border-amber-500/50 hover:border-amber-500";
    bgGradient = "bg-amber-500/[0.06]";
  } else if (room.status === "MAINTENANCE") {
    statusBadge = "bg-purple-700 text-white";
    statusText = "Maintenance";
    borderColor = "border-purple-500/40 hover:border-purple-500";
    bgGradient = "bg-purple-500/[0.04]";
  }

  return (
    <div
      onClick={onClick}
      className={`relative border rounded-xl p-3 shadow-xs transition-all cursor-pointer select-none flex flex-col justify-between min-h-[154px] ${borderColor} ${bgGradient}`}
    >
      {/* Top Strip: Room Number & Status */}
      <div>
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-xl sm:text-2xl tracking-tight text-foreground">
              {room.roomNumber}
            </span>
            {isLocked && <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
          </div>
          <Badge className={`text-[10px] px-1.5 py-0 font-medium ${statusBadge}`}>
            {statusText}
          </Badge>
        </div>

        {/* Special Badges: Standby / Monthly / Price */}
        <div className="flex flex-wrap gap-1 mt-1">
          {isStandby && (
            <Badge
              variant="outline"
              className="text-[9px] px-1 py-0 border-amber-500 text-amber-700 dark:text-amber-400 bg-amber-500/10 font-semibold"
            >
              Standby {!allStandardOccupied && "• Warn"}
            </Badge>
          )}
          {activeBooking?.stayType === "MONTHLY" && (
            <Badge
              variant="outline"
              className="text-[9px] px-1 py-0 border-blue-500 text-blue-700 dark:text-blue-400 bg-blue-500/10 font-semibold"
            >
              Monthly
            </Badge>
          )}
          {room.defaultHintPrice && (
            <span className="text-[10px] text-muted-foreground font-semibold">
              ₹{room.defaultHintPrice}
            </span>
          )}
        </div>
      </div>

      {/* Middle: Active Guest, Upgraded Cleaning CTA, Maintenance Summary, or Amenities */}
      <div className="my-2">
        {room.status === "OCCUPIED" && guest && metrics ? (
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-foreground truncate flex items-center justify-between">
              <div className="flex items-center gap-1 truncate">
                <User className="h-3 w-3 text-primary shrink-0" />
                <span className="truncate">{guest.fullName}</span>
              </div>
              <Badge variant="outline" className="text-[9px] px-1 py-0 font-medium shrink-0">
                {metrics.unitLabel === "day" ? `Day ${metrics.elapsedUnits}` : `Mo ${metrics.elapsedUnits}`}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>
                Paid: <strong className="text-emerald-600 font-semibold">₹{activeBooking.totalPaid}</strong>
              </span>
              <span>
                Due:{" "}
                <strong
                  className={
                    metrics.balanceDue > 0
                      ? "text-rose-600 font-semibold"
                      : "text-emerald-600 font-semibold"
                  }
                >
                  ₹{metrics.balanceDue}
                </strong>
              </span>
            </div>
            <div className="text-[10px] text-muted-foreground truncate">
              {activeBooking.expectedCheckOut
                ? `Out: ${new Date(activeBooking.expectedCheckOut).toLocaleDateString()} (12 PM)`
                : "Open-Ended (12 PM)"}
            </div>
          </div>
        ) : room.status === "NEEDS_CLEANING" && !isLocked ? (
          <div className="space-y-2 py-0.5">
            <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Housekeeping Due</span>
            </div>
            <button
              type="button"
              disabled={isCleaning}
              onClick={(e) => {
                e.stopPropagation();
                onQuickClean();
              }}
              className="w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all disabled:opacity-60"
            >
              {isCleaning ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Mark Cleaned</span>
                </>
              )}
            </button>
          </div>
        ) : room.status === "MAINTENANCE" && !isLocked ? (
          <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-2 text-center space-y-1">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-purple-700 dark:text-purple-300">
              <Wrench className="h-3.5 w-3.5" />
              <span>Under Maintenance</span>
            </div>
            <p className="text-[10px] text-muted-foreground truncate">
              {room.issues?.[0]?.title || "Tap to manage issue"}
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1 text-muted-foreground">
            {/* Cooling badge */}
            <span className="inline-flex items-center gap-0.5 text-[10px] bg-muted px-1.5 py-0.5 rounded">
              <Wind className="h-2.5 w-2.5" />
              {room.cooling === "AC"
                ? "AC"
                : room.cooling === "FAN_COOLER"
                ? "Cooler"
                : "Fan"}
            </span>

            {/* Bed type */}
            <span className="inline-flex items-center gap-0.5 text-[10px] bg-muted px-1.5 py-0.5 rounded">
              <BedDouble className="h-2.5 w-2.5" />
              {room.bedType === "BETTER_BED"
                ? "Better"
                : room.bedType === "DOUBLE_BED"
                ? "Double"
                : room.bedType === "SINGLE_BED"
                ? "Single"
                : "Normal"}
            </span>

            {/* Bath */}
            {room.isAttached && (
              <span className="inline-flex items-center text-[10px] bg-muted px-1.5 py-0.5 rounded">
                Bath
              </span>
            )}
            {/* TV */}
            {room.hasTv && (
              <span className="inline-flex items-center text-[10px] bg-muted px-1.5 py-0.5 rounded">
                TV
              </span>
            )}
            {/* Kitchen */}
            {room.hasKitchen && (
              <span className="inline-flex items-center text-[10px] bg-muted px-1.5 py-0.5 rounded">
                Kitchen
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card Footer: Sub-hint, Issue count & Manual Clean/Maintenance button */}
      <div className="text-[10px] text-muted-foreground border-t pt-1.5 flex items-center justify-between gap-1">
        <span className="truncate">
          {room.notes || (room.status === "AVAILABLE" ? "Tap for Check-In" : "")}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {room.issues?.length > 0 && (
            <span className="text-rose-500 font-bold">
              {room.issues.length} {room.issues.length === 1 ? "Issue" : "Issues"}
            </span>
          )}
          {!isLocked && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenStatusModal();
              }}
              className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              title="Clean / Maintenance Options"
              aria-label={`Clean or Maintenance options for Room ${room.roomNumber}`}
            >
              <Wrench className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
