import { vi } from "vitest";
import { randomUUID } from "crypto";

vi.mock("../../src/services/azureBlob.ts", () => ({
    uploadProfilePicture: vi.fn(async () => "test-profile-picture.jpg"),
    uploadApplicationProfilePicture: vi.fn(async () => `applications/profile/${randomUUID()}.jpg`),
    uploadApplicationIdPicture: vi.fn(async () => `applications/id/${randomUUID()}.jpg`),
    deleteApplicationProfilePicture: vi.fn(async () => undefined),
    deleteApplicationIdPicture: vi.fn(async () => undefined),
    updateProfilePicture: vi.fn(async (blobName: string) => blobName),
    generateProfilePictureSASUrl: vi.fn((blobName: string) => `https://test.invalid/${blobName}`),
}));

vi.mock("../../src/services/email.ts", () => ({
    sendPasswordResetOTP: vi.fn(async (email: string) => ({
        accepted: [email],
        rejected: [],
    })),
    sendAccountApprovedEmail: vi.fn(async () => ({ accepted: ["test@example.com"], rejected: [] })),
    sendApplicationRejectionEmail: vi.fn(async () => ({ accepted: ["test@example.com"], rejected: [] })),
    sendOfficerAccountCreatedEmail: vi.fn(async (email: string) => ({
        accepted: [email],
        rejected: [],
    })),
    sendEmailUpdateEmail: vi.fn(async (email: string) => ({
        accepted: [email],
        rejected: [],
    })),
}));

vi.mock("../../src/index.ts", () => ({
    io: {
        to: vi.fn(() => ({
            emit: vi.fn(),
        })),
    },
}));
