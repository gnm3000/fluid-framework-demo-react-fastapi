import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { Dashboard } from './routes/Dashboard'
import { ProductView } from './routes/ProductView'

const rootRoute = createRootRoute()

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Dashboard,
})

const productRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/products/$productId',
  component: ProductView,
})

const routeTree = rootRoute.addChildren([dashboardRoute, productRoute])

export const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
