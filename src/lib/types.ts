export type NotificationType = 'success' | 'error' | 'warning' | 'info'

export interface Book {
    id: string;
    title: string;
    author: string;
    order: number;
    isbn?: string;
    cover?: string | null;
    pages?: number | null;
    published_year?: number | null;
    language?: string | null;
    in_series?: boolean;
    details_fetched_at?: Date | null;
}

export interface BookDetails {
    pages: number | null;
    publishedYear: number | null;
    language: string | null;
    cover: string | null;
}

export interface UserId {
    id: string;
}
