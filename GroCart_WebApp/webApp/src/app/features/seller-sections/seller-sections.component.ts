import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';

interface SectionDto {
  id: number;
  name: string;
  slug: string;
  isActive: boolean;
  displayOrder: number;
}

interface SellerDto {
  id: string;
  storeName: string;
  phoneNumber?: string;
  isApproved: boolean;
  allowedSections: Array<{ id: number; name: string; slug: string }>;
}

@Component({
  selector: 'app-seller-sections',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div style="padding:24px;max-width:1100px;margin:0 auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <div>
          <h2 style="margin:0;font-size:24px;">Admin: Store Sections &amp; Seller Permissions</h2>
          <p style="margin:4px 0 0;color:#64748b;font-size:13px;">
            Manage store verticals (Grocery, Stationery, Sports, etc.) and restrict each Seller partner strictly to their Admin-approved Sections.
          </p>
        </div>
        <a routerLink="/dashboard" style="color:#0f172a;text-decoration:none;font-weight:600;">← Back to Dashboard</a>
      </div>

      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:18px;margin-bottom:20px;">
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
          <label style="font-size:13px;font-weight:600;">Admin Bearer Token:</label>
          <input [(ngModel)]="adminToken" placeholder="Paste Admin JWT token" style="flex:1;min-width:260px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;" />
          <button (click)="loadAll()" style="background:#0f172a;color:#fff;padding:8px 16px;border:none;border-radius:8px;cursor:pointer;font-weight:600;">
            Load Sections &amp; Sellers
          </button>
        </div>
        @if (statusMessage()) {
          <p style="margin:10px 0 0;font-size:13px;color:#059669;">{{ statusMessage() }}</p>
        }
        @if (errorMessage()) {
          <p style="margin:10px 0 0;font-size:13px;color:#dc2626;">{{ errorMessage() }}</p>
        }
      </div>

      <!-- CREATE SECTION -->
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:18px;margin-bottom:20px;">
        <h3 style="margin:0 0 12px;font-size:16px;">Sections Catalog</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
          @for (sec of sections(); track sec.id) {
            <span style="background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:6px 12px;border-radius:20px;font-size:13px;font-weight:600;">
              {{ sec.name }}
            </span>
          }
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input [(ngModel)]="newSectionName" placeholder="Add new section (e.g. Bakery, Pet Care)" style="padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;min-width:260px;" />
          <button (click)="createSection()" style="background:#10b981;color:#fff;padding:8px 16px;border:none;border-radius:8px;cursor:pointer;font-weight:600;">
            + Add Section
          </button>
        </div>
      </div>

      <!-- SELLER PERMISSIONS -->
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:18px;">
        <h3 style="margin:0 0 12px;font-size:16px;">Seller Section Permissions</h3>
        @for (seller of sellers(); track seller.id) {
          <div style="border-top:1px solid #e2e8f0;padding:14px 0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div>
              <strong>{{ seller.storeName }}</strong>
              <span style="margin-left:8px;font-size:12px;color:#64748b;">{{ seller.phoneNumber }}</span>
              <span style="margin-left:8px;font-size:12px;font-weight:700;" [style.color]="seller.isApproved ? '#059669' : '#d97706'">
                {{ seller.isApproved ? 'Approved' : 'Pending' }}
              </span>
            </div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
              @for (sec of sections(); track sec.id) {
                <label style="display:flex;align-items:center;gap:4px;font-size:13px;cursor:pointer;">
                  <input type="checkbox" [checked]="isSectionEnabled(seller, sec.id)" (change)="toggleSellerSection(seller, sec.id)" />
                  {{ sec.name }}
                </label>
              }
              <button (click)="saveSellerSections(seller)" style="background:#0f172a;color:#fff;padding:6px 14px;border:none;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;">
                {{ seller.isApproved ? 'Save Allowed Sections' : 'Approve + Save Sections' }}
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `
})
export class SellerSectionsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  adminToken = '';
  newSectionName = '';

  readonly sections = signal<SectionDto[]>([]);
  readonly sellers = signal<SellerDto[]>([]);
  readonly statusMessage = signal('');
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadSections();
  }

  private authHeaders(): HttpHeaders {
    const clean = this.adminToken.replace(/^Bearer\s+/i, '').trim();
    return clean ? new HttpHeaders({ Authorization: `Bearer ${clean}` }) : new HttpHeaders();
  }

  loadAll(): void {
    this.statusMessage.set('');
    this.errorMessage.set('');
    this.loadSections();
    this.http.get<{ data: SellerDto[] }>(`${this.baseUrl}/admin/sellers`, { headers: this.authHeaders() }).subscribe({
      next: res => this.sellers.set(res.data || []),
      error: err => this.errorMessage.set(err?.error?.message || 'Admin token required to view/manage sellers.')
    });
  }

  loadSections(): void {
    this.http.get<{ data: SectionDto[] }>(`${this.baseUrl}/Section`).subscribe({
      next: res => this.sections.set(res.data || [])
    });
  }

  createSection(): void {
    if (!this.newSectionName.trim()) return;
    this.http.post(`${this.baseUrl}/Section`, { name: this.newSectionName.trim(), isActive: true }, { headers: this.authHeaders() }).subscribe({
      next: () => {
        this.newSectionName = '';
        this.statusMessage.set('Section created successfully.');
        this.loadSections();
      },
      error: err => this.errorMessage.set(err?.error?.message || 'Failed to create section (Admin auth required).')
    });
  }

  isSectionEnabled(seller: SellerDto, sectionId: number): boolean {
    return seller.allowedSections.some(s => s.id === sectionId);
  }

  toggleSellerSection(seller: SellerDto, sectionId: number): void {
    const sec = this.sections().find(s => s.id === sectionId);
    if (!sec) return;
    const exists = seller.allowedSections.some(s => s.id === sectionId);
    seller.allowedSections = exists
      ? seller.allowedSections.filter(s => s.id !== sectionId)
      : [...seller.allowedSections, { id: sec.id, name: sec.name, slug: sec.slug }];
  }

  saveSellerSections(seller: SellerDto): void {
    const sectionIds = seller.allowedSections.map(s => s.id);
    const req$ = seller.isApproved
      ? this.http.put(`${this.baseUrl}/admin/sellers/${seller.id}/sections`, { sectionIds }, { headers: this.authHeaders() })
      : this.http.put(`${this.baseUrl}/admin/sellers/approve/${seller.id}`, { allowedSectionIds: sectionIds }, { headers: this.authHeaders() });

    req$.subscribe({
      next: () => {
        this.statusMessage.set(`Updated allowed sections for ${seller.storeName}.`);
        this.loadAll();
      },
      error: err => this.errorMessage.set(err?.error?.message || 'Failed to update seller permissions.')
    });
  }
}
