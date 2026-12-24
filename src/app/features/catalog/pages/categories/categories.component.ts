import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ADMIN_PERMISSIONS } from '../../../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { ConfirmService } from '../../../../shared/confirm.service';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  AdminCategorySummary,
  CategoriesApiService,
} from '../../data-access/categories-api.service';

@Component({
  selector: 'app-categories',
  standalone: true,
  imports: [FormsModule, ApiErrorComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Categories</h1>
        <p class="muted">
          Manage category hierarchy, images, storefront visibility, and archive lifecycle with
          domain-enforced blockers.
        </p>
      </div>
      @if (canManage()) {
        <button type="button" class="button small" (click)="startCreate()">+ New category</button>
      }
    </div>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }
    @if (notice(); as msg) {
      <div class="notice-bar success" role="status">{{ msg }}</div>
    }

    @if (editorOpen() && canManage()) {
      <section class="panel" aria-label="Category editor">
        <h2>{{ editingId() ? 'Edit Category' : 'Create Category' }}</h2>
        <form class="stack" (ngSubmit)="save()">
          <div class="inline-form">
            <div class="field">
              <label for="cat-name">Category name</label>
              <input
                id="cat-name"
                name="name"
                type="text"
                required
                maxlength="200"
                [ngModel]="formName()"
                (ngModelChange)="formName.set($event)"
              />
            </div>
            <div class="field">
              <label for="cat-parent">Parent category</label>
              <select
                id="cat-parent"
                name="parentId"
                [ngModel]="formParentId()"
                (ngModelChange)="formParentId.set($event)"
              >
                <option value="">(Root category)</option>
                @for (p of parentOptions(); track p.id) {
                  <option [value]="p.id">{{ p.name }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="cat-img">Image URL (optional)</label>
              <input
                id="cat-img"
                name="imageUrl"
                type="url"
                maxlength="2048"
                placeholder="https://…"
                [ngModel]="formImageUrl()"
                (ngModelChange)="formImageUrl.set($event)"
              />
            </div>
            <div class="field">
              <label>
                <input
                  type="checkbox"
                  name="isVisible"
                  [ngModel]="formVisible()"
                  (ngModelChange)="formVisible.set($event)"
                />
                Visible in storefront navigation
              </label>
            </div>
          </div>
          <div class="actions">
            <button type="submit" class="button small" [disabled]="busy() || !formName().trim()">
              {{ editingId() ? 'Save changes' : 'Create category' }}
            </button>
            <button type="button" class="button secondary small" (click)="editorOpen.set(false)">
              Cancel
            </button>
          </div>
        </form>
      </section>
    }

    <section class="panel">
      <div class="filter-bar">
        <div class="field">
          <label for="cat-search">Search</label>
          <input
            id="cat-search"
            type="search"
            placeholder="Name or parent…"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
          />
        </div>
        <div class="field">
          <label for="cat-vis">Visibility</label>
          <select
            id="cat-vis"
            [ngModel]="visibilityFilter()"
            (ngModelChange)="visibilityFilter.set($event)"
          >
            <option value="all">All</option>
            <option value="visible">Storefront visible</option>
            <option value="hidden">Hidden</option>
          </select>
        </div>
        <div class="field">
          <label>
            <input
              type="checkbox"
              [ngModel]="includeArchived()"
              (ngModelChange)="includeArchived.set($event); load()"
            />
            Include archived
          </label>
        </div>
        <button type="button" class="button secondary small" (click)="load()">Apply</button>
      </div>

      @if (loading() && categories().length === 0) {
        <p class="muted">Loading categories…</p>
      } @else if (categories().length === 0) {
        <p class="muted">No categories found.</p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Parent</th>
                <th>Lifecycle</th>
                <th class="numeric">Active Children</th>
                <th class="numeric">Active Products</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (c of categories(); track c.id) {
                <tr>
                  <td>
                    <strong>{{ c.name }}</strong>
                    @if (c.imageUrl) {
                      <div class="muted">Image configured</div>
                    }
                  </td>
                  <td>{{ c.parentCategoryName || 'Root' }}</td>
                  <td>
                    <div class="chip-row">
                      @if (c.isArchived) {
                        <app-status-badge label="Archived" tone="danger" />
                      } @else if (c.isVisible) {
                        <app-status-badge label="Visible" tone="success" />
                      } @else {
                        <app-status-badge label="Hidden" tone="warning" />
                      }
                    </div>
                  </td>
                  <td class="numeric">{{ c.activeChildCount }}</td>
                  <td class="numeric">{{ c.activeProductCount }} / {{ c.totalProductCount }}</td>
                  <td>
                    @if (canManage()) {
                      <div class="actions">
                        @if (!c.isArchived) {
                          <button
                            type="button"
                            class="button secondary small"
                            (click)="startEdit(c)"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            class="button secondary small"
                            [disabled]="busy()"
                            (click)="toggleVisibility(c)"
                          >
                            {{ c.isVisible ? 'Hide' : 'Show' }}
                          </button>
                          <button
                            type="button"
                            class="button danger secondary small"
                            [disabled]="busy()"
                            (click)="archive(c)"
                          >
                            Archive
                          </button>
                        } @else {
                          <button
                            type="button"
                            class="button small"
                            [disabled]="busy()"
                            (click)="restore(c, false)"
                          >
                            Restore
                          </button>
                          @if (c.parentCategoryId) {
                            <button
                              type="button"
                              class="button secondary small"
                              [disabled]="busy()"
                              (click)="restore(c, true)"
                            >
                              Restore as root
                            </button>
                          }
                        }
                      </div>
                    } @else {
                      <span class="muted">Read only</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class CategoriesComponent implements OnInit {
  private readonly api = inject(CategoriesApiService);
  private readonly auth = inject(StaffAuthService);
  private readonly confirm = inject(ConfirmService);

  readonly categories = signal<readonly AdminCategorySummary[]>([]);
  readonly search = signal('');
  readonly includeArchived = signal(true);
  readonly visibilityFilter = signal<'all' | 'visible' | 'hidden'>('all');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);

  readonly editorOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly editingVersion = signal('');
  readonly formName = signal('');
  readonly formParentId = signal('');
  readonly formImageUrl = signal('');
  readonly formVisible = signal(true);

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.catalogManage));
  readonly parentOptions = computed(() =>
    this.categories().filter((c) => !c.isArchived && c.id !== this.editingId()),
  );

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const vis =
        this.visibilityFilter() === 'visible'
          ? true
          : this.visibilityFilter() === 'hidden'
            ? false
            : null;
      this.categories.set(await this.api.list(this.search(), this.includeArchived(), vis));
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  startCreate(): void {
    this.editingId.set(null);
    this.editingVersion.set('');
    this.formName.set('');
    this.formParentId.set('');
    this.formImageUrl.set('');
    this.formVisible.set(true);
    this.editorOpen.set(true);
  }

  startEdit(cat: AdminCategorySummary): void {
    this.editingId.set(cat.id);
    this.editingVersion.set(cat.version);
    this.formName.set(cat.name);
    this.formParentId.set(cat.parentCategoryId ?? '');
    this.formImageUrl.set(cat.imageUrl ?? '');
    this.formVisible.set(cat.isVisible);
    this.editorOpen.set(true);
  }

  async save(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const payload = {
        name: this.formName().trim(),
        parentCategoryId: this.formParentId() || null,
        imageUrl: this.formImageUrl().trim() || null,
        isVisible: this.formVisible(),
      };
      if (this.editingId()) {
        await this.api.update(this.editingId()!, this.editingVersion(), payload);
        this.notice.set('Category updated.');
      } else {
        await this.api.create(payload);
        this.notice.set('Category created.');
      }
      this.editorOpen.set(false);
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async toggleVisibility(cat: AdminCategorySummary): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.api.setVisibility(cat.id, cat.version, !cat.isVisible);
      this.notice.set(`Category '${cat.name}' is now ${!cat.isVisible ? 'visible' : 'hidden'}.`);
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async archive(cat: AdminCategorySummary): Promise<void> {
    const ok = await this.confirm.ask(
      `Archive '${cat.name}'?`,
      'Archived categories are hidden from the storefront. Archiving is blocked if active child categories or active products remain assigned.',
      'Archive category',
    );
    if (!ok) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.api.archive(cat.id, cat.version);
      this.notice.set(`Category '${cat.name}' archived.`);
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async restore(cat: AdminCategorySummary, clearParent: boolean): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.api.restore(cat.id, cat.version, { clearParent });
      this.notice.set(`Category '${cat.name}' restored as hidden for review.`);
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}
