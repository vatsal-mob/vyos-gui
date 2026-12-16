import { create } from "zustand";
import { persist } from "zustand/middleware";

type Navigation = {
  favorites: string[];
  recent: string[];
  collapsed: string[];
  toggleFavorite: (path: string) => void;
  visit: (path: string) => void;
  toggleGroup: (group: string) => void;
};

function toggle(items: string[], value: string) {
  return items.includes(value)
    ? items.filter((item) => item !== value)
    : [...items, value];
}

export const useNavigation = create<Navigation>()(
  persist(
    (set) => ({
      favorites: [],
      recent: [],
      collapsed: [],
      toggleFavorite: (path) =>
        set(({ favorites }) => ({ favorites: toggle(favorites, path) })),
      visit: (path) =>
        set(({ recent }) => ({
          recent: [path, ...recent.filter((item) => item !== path)].slice(0, 5),
        })),
      toggleGroup: (group) =>
        set(({ collapsed }) => ({ collapsed: toggle(collapsed, group) })),
    }),
    { name: "vyos-navigation" },
  ),
);
