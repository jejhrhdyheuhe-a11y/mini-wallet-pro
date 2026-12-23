import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  // Pages reopened within a few seconds show their saved data instead of asking the database
  // again; live wallet updates and every payment still refresh it at once.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 20_000 } },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // A new page starts at the top at once; the smooth scroll is for in-page jumps only.
    scrollRestorationBehavior: "instant",
    // Start fetching a page's code as soon as a finger or pointer lands on its link.
    defaultPreload: "intent",
    defaultPreloadDelay: 0,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
