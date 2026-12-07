import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from './api-client';
import { resolveServiceUrl } from './server-config';
import { useAuthStore } from '@/stores/auth-store';
import { useServerStore } from '@/stores/server-store';

export const CONTACTS_LAST_SYNC_STORAGE_KEY = 'nebron:contacts_last_synced';
export const MAX_CONTACTS_COUNT = 5000;
export const MAX_CONTACT_CSV_BYTES = 5 * 1024 * 1024;

export interface CsvPreviewRow {
  name: string;
  email: string;
  phone: string;
}

export interface CsvPreviewSummary {
  previewRows: CsvPreviewRow[];
  totalRows: number;
}

export interface MatchedContactFriend {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
  isFollowing: boolean;
}

export interface ContactsUploadResponse {
  totalParsed: number;
  matched: MatchedContactFriend[];
  unmatchedEmails: string[];
  uploadedAt: string;
}

export interface ContactInviteRecord {
  id: string;
  email: string;
  status: 'pending' | 'accepted' | 'expired';
  inviteCode: string;
  acceptedByUserId: string | null;
  acceptedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface LatestContactsSync {
  lastUploadedAt: string | null;
  contactCount: number;
  matchedCount: number;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

export function parseContactsCsvPreview(csvText: string): CsvPreviewSummary {
  if (!csvText.trim()) {
    throw new Error('Please paste CSV contacts or enter rows first.');
  }

  const matrix = parseCsvRows(csvText);
  if (matrix.length < 2) {
    throw new Error('CSV must contain a header row and at least one contact row.');
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const emailCols = ['email', 'e-mail', 'email address', 'e-mail 1 - value', 'mail'];
  const phoneCols = ['phone', 'phone number', 'mobile', 'phone 1 - value', 'telephone'];
  const nameCols = ['name', 'full name', 'given name', 'first name'];

  const emailIdx = headers.findIndex((h) => emailCols.includes(h));
  const phoneIdx = headers.findIndex((h) => phoneCols.includes(h));
  const nameIdx = headers.findIndex((h) => nameCols.includes(h));
  const firstIdx = headers.indexOf('first name');
  const lastIdx = headers.indexOf('last name');

  if (emailIdx === -1 && phoneIdx === -1 && nameIdx === -1) {
    throw new Error('CSV must include columns like name, email, or phone.');
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_CONTACTS_COUNT) {
    throw new Error(`CSV exceeds the ${MAX_CONTACTS_COUNT} contact limit.`);
  }

  const previewRows: CsvPreviewRow[] = dataRows.slice(0, 5).map((cols) => {
    const first = firstIdx >= 0 ? cols[firstIdx] || '' : '';
    const last = lastIdx >= 0 ? cols[lastIdx] || '' : '';
    const full = [first, last].filter(Boolean).join(' ');
    return {
      name: (nameIdx >= 0 ? cols[nameIdx] : '') || full,
      email: emailIdx >= 0 ? cols[emailIdx] || '' : '',
      phone: phoneIdx >= 0 ? cols[phoneIdx] || '' : '',
    };
  });

  return {
    previewRows,
    totalRows: dataRows.length,
  };
}

export async function getSavedContactsLastSync(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(CONTACTS_LAST_SYNC_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function saveContactsLastSync(iso: string): Promise<void> {
  try {
    await AsyncStorage.setItem(CONTACTS_LAST_SYNC_STORAGE_KEY, iso);
  } catch {
    // Ignore storage error
  }
}

function uploadCsvMultipart(url: string, accessToken: string, csvText: string): Promise<ContactsUploadResponse> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    const encoded = encodeURIComponent(csvText);
    formData.append('file', {
      uri: `data:text/csv;charset=utf-8,${encoded}`,
      name: 'contacts.csv',
      type: 'text/csv',
    } as unknown as Blob);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as ContactsUploadResponse);
        } catch {
          reject(new Error('Invalid response from contacts upload'));
        }
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: string; message?: string };
          reject(new Error(parsed.message || parsed.error || `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      }
    };
    xhr.onerror = () => reject(new Error('Network error uploading contacts'));
    xhr.send(formData);
  });
}

export const contactsApi = {
  async uploadCsvText(csvText: string): Promise<ContactsUploadResponse> {
    if (csvText.length > MAX_CONTACT_CSV_BYTES) {
      throw new Error('CSV must be 5 MB or smaller.');
    }
    const token = useAuthStore.getState().accessToken;
    if (!token) {
      throw new Error('Authentication required.');
    }
    const serverConfig = useServerStore.getState().config;
    const url = resolveServiceUrl('core', '/contacts/upload', serverConfig);
    const res = await uploadCsvMultipart(url, token, csvText);
    await saveContactsLastSync(res.uploadedAt);
    return res;
  },

  async getLatestSync(): Promise<LatestContactsSync> {
    return apiRequest<LatestContactsSync>('core', '/contacts/uploads/latest');
  },

  async sendInvites(emails: string[]): Promise<{
    sent: number;
    failed: string[];
    invites: ContactInviteRecord[];
  }> {
    return apiRequest('core', '/contacts/invite', {
      method: 'POST',
      body: JSON.stringify({ emails }),
    });
  },

  async listInvites(): Promise<ContactInviteRecord[]> {
    const res = await apiRequest<{ invites: ContactInviteRecord[] }>('core', '/contacts/invites');
    return res.invites || [];
  },
};
