import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ADMIN_PERMISSIONS, AdminPermission } from '../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../core/auth/staff-auth.service';
import { ConfirmService } from '../../shared/confirm.service';
import { ConfirmationComponent } from '../../shared/confirmation.component';
import { StepUpMfaComponent } from '../../shared/step-up-mfa.component';

interface NavLinkItem {
  path: string;
  label: string;
  icon: string;
  permissions: readonly AdminPermission[];
}

interface NavGroup {
  title: string;
  links: readonly NavLinkItem[];
}

const ALL_NAV_GROUPS: readonly NavGroup[] = [
  {
    title: 'Overview',
    links: [
      {
        path: '/dashboard',
        label: 'Dashboard',
        icon: '◈',
        permissions: [ADMIN_PERMISSIONS.dashboardView],
      },
    ],
  },
  {
    title: 'Operations',
    links: [
      {
        path: '/orders',
        label: 'Orders',
        icon: '☰',
        permissions: [ADMIN_PERMISSIONS.ordersRead],
      },
      {
        path: '/customers',
        label: 'Customers',
        icon: '◎',
        permissions: [ADMIN_PERMISSIONS.customersRead],
      },
    ],
  },
  {
    title: 'Catalog',
    links: [
      {
        path: '/products',
        label: 'Products',
        icon: '▦',
        permissions: [ADMIN_PERMISSIONS.catalogRead],
      },
      {
        path: '/categories',
        label: 'Categories',
        icon: '⊞',
        permissions: [ADMIN_PERMISSIONS.catalogRead],
      },
      {
        path: '/brands',
        label: 'Brands',
        icon: '◇',
        permissions: [ADMIN_PERMISSIONS.catalogRead],
      },
      {
        path: '/deleted',
        label: 'Deleted products',
        icon: '↺',
        permissions: [ADMIN_PERMISSIONS.catalogRead],
      },
    ],
  },
  {
    title: 'Inventory',
    links: [
      {
        path: '/inventory',
        label: 'Stock levels',
        icon: '▤',
        permissions: [ADMIN_PERMISSIONS.inventoryRead],
      },
      {
        path: '/inventory/warehouses',
        label: 'Warehouses',
        icon: '⌂',
        permissions: [ADMIN_PERMISSIONS.inventoryRead],
      },
      {
        path: '/inventory/movements',
        label: 'Movements',
        icon: '⇅',
        permissions: [ADMIN_PERMISSIONS.inventoryRead],
      },
      {
        path: '/inventory/alerts',
        label: 'Stock alerts',
        icon: '▲',
        permissions: [ADMIN_PERMISSIONS.inventoryRead],
      },
    ],
  },
  {
    title: 'Intelligence',
    links: [
      {
        path: '/reports',
        label: 'Reports & analytics',
        icon: '▥',
        permissions: [
          ADMIN_PERMISSIONS.reportsSalesRead,
          ADMIN_PERMISSIONS.reportsOrdersRead,
          ADMIN_PERMISSIONS.reportsCatalogRead,
          ADMIN_PERMISSIONS.reportsInventoryRead,
          ADMIN_PERMISSIONS.reportsCustomersRead,
          ADMIN_PERMISSIONS.reportsRefundsRead,
        ],
      },
      {
        path: '/reports/wishlist',
        label: 'Wishlist insights',
        icon: '♡',
        permissions: [ADMIN_PERMISSIONS.reportsWishlistRead],
      },
    ],
  },
  {
    title: 'Administration',
    links: [
      {
        path: '/administration/staff',
        label: 'Staff & roles',
        icon: '⚑',
        permissions: [ADMIN_PERMISSIONS.staffRead],
      },
      {
        path: '/administration/audit',
        label: 'Audit log',
        icon: '▤',
        permissions: [ADMIN_PERMISSIONS.auditRead],
      },
      {
        path: '/connection',
        label: 'System health',
        icon: '⇄',
        permissions: [ADMIN_PERMISSIONS.systemHealthRead, ADMIN_PERMISSIONS.dashboardView],
      },
    ],
  },
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ConfirmationComponent, StepUpMfaComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  readonly auth = inject(StaffAuthService);
  readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  readonly menuOpen = signal(false);
  readonly currentPath = signal(this.router.url);
  readonly darkTheme = signal(false);

  @ViewChild('main') private main?: ElementRef<HTMLElement>;

  readonly isAuthRoute = computed(() => this.currentPath().startsWith('/sign-in'));

  readonly visibleGroups = computed(() => {
    const granted = this.auth.permissions();
    return ALL_NAV_GROUPS.map((group) => ({
      title: group.title,
      links: group.links.filter((link) => link.permissions.some((p) => granted.has(p))),
    })).filter((group) => group.links.length > 0);
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.currentPath.set(event.urlAfterRedirects);
        this.menuOpen.set(false);
        this.main?.nativeElement.focus();
      });
  }

  toggleTheme(): void {
    const next = !this.darkTheme();
    this.darkTheme.set(next);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset['theme'] = next ? 'dark' : 'light';
    }
  }
}
