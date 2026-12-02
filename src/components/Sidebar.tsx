import React from 'react';
import {
  BarChart3,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderKanban,
  GitCompareArrows,
  LayoutDashboard,
  Lightbulb,
  Moon,
  Share2,
  Sun,
  Target,
  X,
} from 'lucide-react';
import type { SidebarTab } from '../types/analytics';

interface SidebarProps {
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  savedCount: number;
  compareCount: number;
  workspaceConnected: boolean;
}

const PRIMARY_ITEMS: { id: SidebarTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'videos', label: 'Video Analytics', icon: BarChart3 },
  { id: 'categories', label: 'Content Categories', icon: FolderKanban },
  { id: 'strategy', label: 'Competitor Strategy', icon: Target },
  { id: 'opportunities', label: 'Content Opportunities', icon: Lightbulb },
  { id: 'compare', label: 'Compare Channels', icon: GitCompareArrows },
  { id: 'saved', label: 'Saved Reports', icon: Bookmark },
  { id: 'export', label: 'CSV Export', icon: Download },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  theme,
  onToggleTheme,
  savedCount,
  compareCount,
  workspaceConnected,
}) => {
  const renderNavItem = (
    id: SidebarTab,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    trailing?: string
  ) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          onSelectTab(id);
          onCloseMobile();
        }}
        title={collapsed ? label : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7300] ${
          isActive
            ? 'bg-[#FF7300]/10 text-[#4A080B] dark:bg-[#FF7300]/15 dark:text-orange-300'
            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100'
        } ${collapsed ? 'justify-center px-2' : 'justify-between'}`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-[#FF7300]' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          />
          {!collapsed && <span className="truncate">{label}</span>}
        </span>
        {!collapsed && trailing && (
          <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
            {trailing}
          </span>
        )}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#13161C] border-r border-zinc-200 dark:border-zinc-800">
      {/* Brand header */}
      <div
        className={`flex items-center h-16 px-4 border-b border-zinc-200 dark:border-zinc-800 ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-7 rounded-md bg-[#4A080B] text-white flex items-center justify-center font-display font-bold text-xs shrink-0"
              aria-hidden="true"
            >
              YT
            </span>
            <span className="font-display font-bold text-sm tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              YT Competitor
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main navigation */}
      <nav aria-label="Dashboard sections" className="flex-1 overflow-y-auto p-3 space-y-1">
        {PRIMARY_ITEMS.map((item) => {
          let trailing: string | undefined;
          if (item.id === 'saved' && savedCount > 0) trailing = String(savedCount);
          if (item.id === 'compare' && compareCount > 0) trailing = `${compareCount}/10`;
          return renderNavItem(item.id, item.label, item.icon, trailing);
        })}

        <div className="pt-3 mt-3 border-t border-zinc-200 dark:border-zinc-800">
          {!collapsed && (
            <div className="px-3 pb-1.5 text-xs font-medium text-zinc-400 dark:text-zinc-500">
              Integrations
            </div>
          )}
          {renderNavItem(
            'workspace',
            'Google Workspace',
            Share2,
            workspaceConnected ? 'On' : undefined
          )}
        </div>
      </nav>

      {/* Theme toggle footer */}
      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap ${
            collapsed ? 'justify-center px-2' : 'justify-start'
          }`}
        >
          {theme === 'light' ? (
            <Moon className="w-4 h-4 shrink-0 text-zinc-500" />
          ) : (
            <Sun className="w-4 h-4 shrink-0 text-[#FF7300]" />
          )}
          {!collapsed && <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-68 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
