import { useState } from 'react';
import {
  Activity,
  BarChart3,
  BedDouble,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  DollarSign,
  Download,
  FileBarChart,
  History,
  LayoutDashboard,
  Menu,
  Percent,
  PlusCircle,
  Settings,
  Sparkles,
  Tag,
  TrendingUp,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface SidebarItem {
  id: string;
  label: string;
  icon: LucideIcon;
  targetId?: string;
  planned?: boolean;
}

export interface SidebarSection {
  id: string;
  title: string;
  items: SidebarItem[];
}

export const MANAGER_SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    id: 'overview',
    title: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, targetId: 'manager-top' },
      { id: 'analytics', label: 'Analytics', icon: BarChart3, targetId: 'manager-analytics' },
    ],
  },
  {
    id: 'room-management',
    title: 'ROOM MANAGEMENT',
    items: [
      { id: 'room-categories', label: 'Room Categories', icon: BedDouble, targetId: 'room-categories' },
      { id: 'add-room-category', label: 'Add Room Category', icon: PlusCircle, targetId: 'add-room-category' },
      { id: 'room-inventory', label: 'Room Inventory', icon: ClipboardList, targetId: 'room-categories' },
      { id: 'room-amenities', label: 'Room Amenities', icon: Sparkles, targetId: 'add-room-category' },
    ],
  },
  {
    id: 'pricing-management',
    title: 'PRICING MANAGEMENT',
    items: [
      { id: 'pricing-rules', label: 'Pricing Rules', icon: Tag, targetId: 'pricing-rules' },
      { id: 'seasonal-pricing', label: 'Seasonal Pricing', icon: Percent, targetId: 'pricing-rules' },
      { id: 'weekend-holiday-pricing', label: 'Weekend & Holiday Pricing', icon: DollarSign, planned: true },
    ],
  },
  {
    id: 'booking-management',
    title: 'BOOKING MANAGEMENT',
    items: [
      { id: 'all-bookings', label: 'All Bookings', icon: CalendarCheck, planned: true },
      { id: 'booking-requests', label: 'Booking Requests', icon: CalendarClock, planned: true },
      { id: 'cancellation-requests', label: 'Cancellation Requests', icon: CalendarX, planned: true },
    ],
  },
  {
    id: 'staff-management',
    title: 'STAFF MANAGEMENT',
    items: [
      { id: 'staff-directory', label: 'Staff Directory', icon: Users, planned: true },
      { id: 'staff-activity', label: 'Staff Activity', icon: Activity, planned: true },
    ],
  },
  {
    id: 'maintenance',
    title: 'MAINTENANCE',
    items: [
      { id: 'maintenance-requests', label: 'Maintenance Requests', icon: Wrench, planned: true },
      { id: 'maintenance-history', label: 'Maintenance History', icon: History, planned: true },
    ],
  },
  {
    id: 'reports',
    title: 'REPORTS',
    items: [
      { id: 'revenue-reports', label: 'Revenue Reports', icon: TrendingUp, planned: true },
      { id: 'occupancy-reports', label: 'Occupancy Reports', icon: FileBarChart, planned: true },
      { id: 'export-reports', label: 'Export Reports', icon: Download, planned: true },
    ],
  },
  {
    id: 'settings',
    title: 'SETTINGS',
    items: [
      { id: 'resort-settings', label: 'Resort Settings', icon: Settings, planned: true },
      { id: 'manager-profile', label: 'Manager Profile', icon: UserCog, planned: true },
    ],
  },
];

interface ManagerSidebarProps {
  activeItemId: string;
  onSelectItem: (item: SidebarItem) => void;
}

export function ManagerSidebar({ activeItemId, onSelectItem }: ManagerSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(MANAGER_SIDEBAR_SECTIONS.map((s) => [s.id, true]))
  );

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleItemClick = (item: SidebarItem) => {
    onSelectItem(item);
    setMobileOpen(false);
  };

  const renderNavContent = (isMobile = false) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-stone-200 px-3 py-3">
        {(!collapsed || isMobile) && (
          <span className="font-serif-display text-sm font-bold tracking-wide text-[#0F2926]">
            Manager Suite
          </span>
        )}
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-3">
        {MANAGER_SIDEBAR_SECTIONS.map((section) => {
          const isExpanded = expandedGroups[section.id] ?? true;
          return (
            <div key={section.id} className="space-y-1">
              {(!collapsed || isMobile) && (
                <button
                  type="button"
                  onClick={() => toggleGroup(section.id)}
                  className="flex w-full items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-500 hover:text-[#0F2926] cursor-pointer"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${isExpanded ? '' : '-rotate-90'}`}
                  />
                </button>
              )}

              {(isExpanded || (collapsed && !isMobile)) && (
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeItemId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleItemClick(item)}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition cursor-pointer ${
                          isActive
                            ? 'bg-[#0F2926] text-white shadow-xs'
                            : item.planned
                            ? 'text-stone-400 hover:bg-stone-100 hover:text-stone-600'
                            : 'text-stone-700 hover:bg-[#FAF8F5] hover:text-[#0F2926]'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#E3C088]' : item.planned ? 'text-stone-400' : 'text-[#9E7840]'
                          }`}
                        />
                        {(!collapsed || isMobile) && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            {item.planned && (
                              <span className="rounded-full bg-stone-200/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-stone-500">
                                Soon
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* Mobile trigger */}
      <div className="mb-4 flex items-center lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F2926] shadow-xs hover:bg-stone-50 cursor-pointer"
        >
          <Menu className="h-4 w-4" />
          Manager Navigation
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 rounded-3xl border border-stone-200 bg-white shadow-xs transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>
    </>
  );
}
