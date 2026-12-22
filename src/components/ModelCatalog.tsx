import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { AssetModelId } from './InspectionDrawer';
import { SERPENT_FISH_REFERENCE_SHEET_URL } from '../serpentfish/types';
import { MERCUSUAR_REFERENCE_SHEET_URL } from '../mercusuar/types';
import { KELP_REFERENCE_SHEET_URL } from '../kelp/types';
import { SEAROCKS_REFERENCE_SHEET_URL } from '../searocks/types';
import { CORALS_REFERENCE_SHEET_URL } from '../corals/types';
import { LEVIATHAN_REFERENCE_SHEET_URL } from '../leviathan/types';
import { MANTA_RAY_REFERENCE_SHEET_URL } from '../mantaray/types';
import { MEDIUM_SAILBOAT_REFERENCE_SHEET_URL } from '../mediumsailboat/types';
import { FISHING_BOAT_REFERENCE_SHEET_URL } from '../fishingboat/types';
import { SAILBOAT_REFERENCE_SHEET_URL } from '../sailboat/types';
import { BOAT_REFERENCE_SHEET_URL } from '../boat/types';
import { HARPOON_REFERENCE_SHEET_URL } from '../harpoon/types';
import { ROD_REFERENCE_SHEET_URL } from '../rod/types';
import { OCTOPUS_REFERENCE_SHEET_URL } from '../octopus/types';
import { REFERENCE_SHEET_URL as SWORDFISH_REFERENCE_SHEET_URL } from '../swordfish/types';

export type CatalogCategory = 'all' | 'structures' | 'packs' | 'creatures' | 'watercraft' | 'gear' | 'pinned';

export interface CatalogModelEntry {
  id: AssetModelId;
  name: string;
  shortName: string;
  category: 'structures' | 'packs' | 'creatures' | 'watercraft' | 'gear';
  categoryLabel: string;
  spec: string;
  thumbnailUrl: string;
  keywords: string;
}

export const MODEL_CATALOG_ITEMS: CatalogModelEntry[] = [
  {
    id: 'serpentfish',
    name: 'Two-Headed Serpent Fish',
    shortName: 'Serpent Fish',
    category: 'creatures',
    categoryLabel: 'Creature',
    spec: '~96 Studs · Twin Heads · Bio-Glow',
    thumbnailUrl: SERPENT_FISH_REFERENCE_SHEET_URL,
    keywords: 'two headed serpent fish hydra sea monster twin heads fangs bioluminescent cyan teal abyssal creature tail fins',
  },
  {
    id: 'mercusuar',
    name: 'Mercusuar Tower (Lighthouse)',
    shortName: 'Mercusuar Tower',
    category: 'structures',
    categoryLabel: 'Landmark',
    spec: '84 Studs · 4 Levels · Cutaway',
    thumbnailUrl: MERCUSUAR_REFERENCE_SHEET_URL,
    keywords: 'mercusuar tower lighthouse coastal landmark beacon fresnel lens spiral staircase cutaway cliff dock pier building',
  },
  {
    id: 'kelp',
    name: 'Blocky Sea Kelp Pack (10×)',
    shortName: 'Sea Kelp (10×)',
    category: 'packs',
    categoryLabel: 'Model Pack',
    spec: '5 Sheet + 5 Var · 1 File',
    thumbnailUrl: KELP_REFERENCE_SHEET_URL,
    keywords: 'blocky sea kelp seaweed giant kelp bush ribbon seagrass glowing bulb red dulse variations flora pack',
  },
  {
    id: 'searocks',
    name: 'Blocky Sea Rocks Pack (12×)',
    shortName: 'Sea Rocks (12×)',
    category: 'packs',
    categoryLabel: 'Model Pack',
    spec: '6 Sheet + 6 Var · 1 File',
    thumbnailUrl: SEAROCKS_REFERENCE_SHEET_URL,
    keywords: 'blocky sea rocks boulder barnacle spire underwater rock arch volcanic basalt columns reef ledge kelp pebble variations pack',
  },
  {
    id: 'corals',
    name: 'Blocky Corals Pack (12×)',
    shortName: 'Corals Pack (12×)',
    category: 'packs',
    categoryLabel: 'Model Pack',
    spec: '6 Sheet + 6 Var · 1 File',
    thumbnailUrl: CORALS_REFERENCE_SHEET_URL,
    keywords: 'blocky corals reef pack staghorn hollow tube table brain sea fan ivory skeleton variations bundle',
  },
  {
    id: 'leviathan',
    name: 'Giant Leviathan Skeleton',
    shortName: 'Leviathan Remains',
    category: 'creatures',
    categoryLabel: 'Creature',
    spec: '~96 Studs · Reef & Kelp',
    thumbnailUrl: LEVIATHAN_REFERENCE_SHEET_URL,
    keywords: 'giant leviathan skeleton remains bones skull ribcage tail coral moss kelp dragon fossil',
  },
  {
    id: 'mantaray',
    name: 'Giant Manta Ray',
    shortName: 'Manta Ray',
    category: 'creatures',
    categoryLabel: 'Creature',
    spec: '~64 Studs · 5 Gill Pairs',
    thumbnailUrl: MANTA_RAY_REFERENCE_SHEET_URL,
    keywords: 'manta ray giant ocean creature wings gills tail pixel camo',
  },
  {
    id: 'mediumsailboat',
    name: 'Medium Sailboat',
    shortName: 'Med Sailboat',
    category: 'watercraft',
    categoryLabel: 'Watercraft',
    spec: '6 Players · 34 SPS · Cutaway',
    thumbnailUrl: MEDIUM_SAILBOAT_REFERENCE_SHEET_URL,
    keywords: 'medium sailboat boat ship cabin bunks mast sails watercraft',
  },
  {
    id: 'fishingboat',
    name: 'Small Fishing Boat',
    shortName: 'Fishing Boat',
    category: 'watercraft',
    categoryLabel: 'Watercraft',
    spec: 'Iron Hull · 3 Players · 26 SPS',
    thumbnailUrl: FISHING_BOAT_REFERENCE_SHEET_URL,
    keywords: 'small fishing boat iron trawler wheelhouse sonar winch watercraft',
  },
  {
    id: 'sailboat',
    name: 'Sail Small Boat',
    shortName: 'Sail Small Boat',
    category: 'watercraft',
    categoryLabel: 'Watercraft',
    spec: '4 Players · 28 SPS · Light',
    thumbnailUrl: SAILBOAT_REFERENCE_SHEET_URL,
    keywords: 'small wooden sailboat mast boom jib keel watercraft',
  },
  {
    id: 'boat',
    name: 'Wooden Small Boat',
    shortName: 'Wooden Boat',
    category: 'watercraft',
    categoryLabel: 'Watercraft',
    spec: '4 Players · 32 SPS · Outboard',
    thumbnailUrl: BOAT_REFERENCE_SHEET_URL,
    keywords: 'wooden small boat utility outboard motor oars anchor watercraft',
  },
  {
    id: 'harpoon',
    name: 'Wooden Harpoon Gun',
    shortName: 'Harpoon Gun',
    category: 'gear',
    categoryLabel: 'Gear',
    spec: 'Detachable Spear · Reel',
    thumbnailUrl: HARPOON_REFERENCE_SHEET_URL,
    keywords: 'wooden harpoon gun spear detachable weapon reel gear',
  },
  {
    id: 'rod',
    name: 'Wooden Fishing Rod',
    shortName: 'Fishing Rod',
    category: 'gear',
    categoryLabel: 'Gear',
    spec: 'Low-Poly · 4 Guide Rings',
    thumbnailUrl: ROD_REFERENCE_SHEET_URL,
    keywords: 'wooden fishing rod reel line pole gear',
  },
  {
    id: 'octopus',
    name: 'Giant Octopus',
    shortName: 'Giant Octopus',
    category: 'creatures',
    categoryLabel: 'Creature',
    spec: '~56 Studs · 8 Arms · Solid PBR',
    thumbnailUrl: OCTOPUS_REFERENCE_SHEET_URL,
    keywords: 'giant octopus tentacles creature ocean suction cups',
  },
  {
    id: 'swordfish',
    name: 'Giant Swordfish',
    shortName: 'Giant Swordfish',
    category: 'creatures',
    categoryLabel: 'Creature',
    spec: 'Titan Series · 128×128 Atlas',
    thumbnailUrl: SWORDFISH_REFERENCE_SHEET_URL,
    keywords: 'giant swordfish marlin fish creature ocean pixel atlas',
  },
];

const PINNED_STORAGE_KEY = 'studio_pinned_models_v1';

interface ModelCatalogProps {
  activeAsset: AssetModelId;
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onSelectAsset: (next: AssetModelId) => void;
}

export function ModelCatalog({
  activeAsset,
  open,
  onToggleOpen,
  onClose,
  onSelectAsset,
}: ModelCatalogProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [category, setCategory] = useState<CatalogCategory>('all');
  const [query, setQuery] = useState('');
  const [pinnedIds, setPinnedIds] = useState<AssetModelId[]>(() => {
    try {
      const raw = window.localStorage.getItem(PINNED_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as AssetModelId[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinnedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [pinnedIds]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open, onClose]);

  const activeEntry = useMemo(
    () => MODEL_CATALOG_ITEMS.find((item) => item.id === activeAsset) ?? MODEL_CATALOG_ITEMS[0],
    [activeAsset]
  );

  const togglePin = (id: AssetModelId) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev]
    );
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = MODEL_CATALOG_ITEMS.filter((item) => {
      if (category === 'pinned' && !pinnedIds.includes(item.id)) return false;
      if (category !== 'all' && category !== 'pinned' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.spec.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.keywords.includes(q)
      );
    });

    // Float pinned items gently to the top while preserving creation order within each group
    return [...list].sort((a, b) => {
      const aPin = pinnedIds.includes(a.id) ? 1 : 0;
      const bPin = pinnedIds.includes(b.id) ? 1 : 0;
      return bPin - aPin;
    });
  }, [category, query, pinnedIds]);

  const categoryTabs: Array<{ id: CatalogCategory; label: string; count: number }> = useMemo(() => {
    const counts = {
      all: MODEL_CATALOG_ITEMS.length,
      structures: MODEL_CATALOG_ITEMS.filter((i) => i.category === 'structures').length,
      packs: MODEL_CATALOG_ITEMS.filter((i) => i.category === 'packs').length,
      creatures: MODEL_CATALOG_ITEMS.filter((i) => i.category === 'creatures').length,
      watercraft: MODEL_CATALOG_ITEMS.filter((i) => i.category === 'watercraft').length,
      gear: MODEL_CATALOG_ITEMS.filter((i) => i.category === 'gear').length,
      pinned: pinnedIds.length,
    };
    const tabs: Array<{ id: CatalogCategory; label: string; count: number }> = [
      { id: 'all', label: 'All', count: counts.all },
      { id: 'structures', label: 'Structures', count: counts.structures },
      { id: 'packs', label: 'Packs', count: counts.packs },
      { id: 'creatures', label: 'Creatures', count: counts.creatures },
      { id: 'watercraft', label: 'Boats', count: counts.watercraft },
      { id: 'gear', label: 'Gear', count: counts.gear },
    ];
    if (counts.pinned > 0) {
      tabs.push({ id: 'pinned', label: 'Pinned', count: counts.pinned });
    }
    return tabs;
  }, [pinnedIds.length]);

  return (
    <div
      ref={containerRef}
      className="fixed bottom-4 right-4 z-30 flex flex-col items-end pointer-events-none"
    >
      {/* Expandable Model Catalog Drawer */}
      {open && (
        <section
          role="dialog"
          aria-label="Stored 3D Model Catalog"
          className="pointer-events-auto mb-2.5 w-[min(392px,calc(100vw-2rem))] max-h-[min(540px,calc(100vh-148px))] bg-white border border-[#D5E0EA] rounded-xl shadow-[0_16px_42px_rgba(22,36,54,0.16)] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#D5E0EA] bg-[#F8FAFC]">
            <div className="flex items-center gap-2 min-w-0">
              <LayoutGrid className="w-4 h-4 text-[#1E4E79] shrink-0" />
              <h2 className="font-display text-sm font-bold text-[#162436] truncate">
                Model Catalog
              </h2>
              <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#EBF1F6] text-[#52677D] tabular-nums">
                {MODEL_CATALOG_ITEMS.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close model catalog"
              className="p-1.5 rounded-lg text-[#52677D] hover:text-[#162436] hover:bg-[#EBF1F6] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search & Category Tabs */}
          <div className="px-3.5 pt-3 pb-2.5 border-b border-[#E5EDF4] space-y-2.5 bg-white">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7A90A6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter stored models..."
                aria-label="Filter stored models"
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#F4F7FA] border border-[#D5E0EA] rounded-lg text-[#162436] placeholder:text-[#7A90A6] focus:outline-none focus:border-[#1E4E79] focus:bg-white transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7A90A6] hover:text-[#162436] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {categoryTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    category === tab.id
                      ? 'bg-[#1E4E79] text-white'
                      : 'bg-[#F4F7FA] text-[#52677D] hover:text-[#162436] hover:bg-[#EBF1F6]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      category === tab.id ? 'text-white/80' : 'text-[#7A90A6]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Model List */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 bg-[#F4F7FA]">
            {filteredItems.length === 0 ? (
              <div className="py-10 px-4 text-center bg-white border border-[#E5EDF4] rounded-lg">
                <p className="text-xs font-medium text-[#162436]">No matching models</p>
                <p className="text-[11px] text-[#52677D] mt-1">
                  Try clearing your search or switching categories.
                </p>
              </div>
            ) : (
              filteredItems.map((item) => {
                const isActive = item.id === activeAsset;
                const isPinned = pinnedIds.includes(item.id);

                return (
                  <div
                    key={item.id}
                    className={`group flex items-center gap-2.5 p-2 rounded-lg border transition-colors ${
                      isActive
                        ? 'bg-white border-[#0EA5A4] shadow-2xs'
                        : 'bg-white border-[#E5EDF4] hover:border-[#B8CADB]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectAsset(item.id);
                        onClose();
                      }}
                      className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <div className="w-[66px] h-[46px] rounded-md border border-[#D5E0EA] bg-[#EEF4F9] overflow-hidden shrink-0">
                        <img
                          src={item.thumbnailUrl}
                          alt={`${item.name} reference preview`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover block"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#162436] truncate">
                            {item.name}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0EA5A4] shrink-0">
                              <Check className="w-3 h-3" />
                              Loaded
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#52677D] mt-0.5">
                          <span className="font-medium text-[#1E4E79]">{item.categoryLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[10.5px] truncate">{item.spec}</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePin(item.id)}
                      aria-label={isPinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
                      title={isPinned ? 'Unpin from top' : 'Pin to top'}
                      className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer ${
                        isPinned
                          ? 'text-[#D98C1A] bg-[#FEF7E8] hover:bg-[#FCECC8]'
                          : 'text-[#9CB0C4] hover:text-[#162436] hover:bg-[#F4F7FA]'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-3.5 py-2 border-t border-[#D5E0EA] bg-white flex items-center justify-between text-[11px] text-[#52677D]">
            <span>Select any mesh to load in viewport</span>
            <span className="font-mono text-[10px] text-[#7A90A6]">Key: M</span>
          </div>
        </section>
      )}

      {/* Bottom-Right Catalog Launcher */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Open stored 3D models catalog (Shortcut: M)"
        className={`pointer-events-auto inline-flex items-center gap-2.5 pl-3 pr-3 py-2 rounded-xl border transition-all cursor-pointer shadow-[0_10px_28px_rgba(22,36,54,0.12)] ${
          open
            ? 'bg-[#1E4E79] border-[#163C5E] text-white'
            : 'bg-white border-[#D5E0EA] text-[#162436] hover:border-[#1E4E79]'
        }`}
      >
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
            open ? 'bg-white/15 text-white' : 'bg-[#EBF1F6] text-[#1E4E79]'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
        </div>

        <div className="text-left leading-tight pr-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold whitespace-nowrap">Catalog</span>
            <span
              className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums ${
                open ? 'bg-white/20 text-white' : 'bg-[#EBF1F6] text-[#1E4E79]'
              }`}
            >
              {MODEL_CATALOG_ITEMS.length}
            </span>
          </div>
          <div
            className={`text-[11px] max-w-[116px] truncate mt-0.5 ${
              open ? 'text-white/80' : 'text-[#52677D]'
            }`}
          >
            {activeEntry.shortName}
          </div>
        </div>

        {open ? (
          <ChevronDown className="w-4 h-4 shrink-0 opacity-85" />
        ) : (
          <ChevronUp className="w-4 h-4 shrink-0 text-[#52677D]" />
        )}
      </button>
    </div>
  );
}
