import { BlobServiceClient, BlobSASPermissions, generateBlobSASQueryParameters, StorageSharedKeyCredential } from "@azure/storage-blob";
import { env } from "../../env.ts";
import { randomUUID } from "crypto";

const blobServiceClient = BlobServiceClient.fromConnectionString(
    env.AZURE_STORAGE_CONNECTION_STRING
);

const containerClient = blobServiceClient.getContainerClient(
    env.AZURE_STORAGE_CONTAINER_NAME
);

const sharedKeyCredential = new StorageSharedKeyCredential(
    env.AZURE_STORAGE_ACCOUNT_NAME,
    env.AZURE_STORAGE_ACCOUNT_KEY
);

export const uploadProfilePicture = async (file: Express.Multer.File) => {
    const fileExtension = file.originalname.split(".").pop();
    
    const blobName = `${randomUUID()}.${fileExtension}`;
    
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    
    await blockBlobClient.uploadData(file.buffer, {
        blobHTTPHeaders: {
            blobContentType: file.mimetype
        }
    });
    
    return blobName;
};

const uploadApplicationPicture = async (file: Express.Multer.File, type: "profile" | "id") => {
    const extensionByMimeType: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    };
    const extension = extensionByMimeType[file.mimetype];
    if (!extension) throw new Error("Unsupported application image type");

    const blobName = `applications/${type}/${randomUUID()}.${extension}`;
    await containerClient.getBlockBlobClient(blobName).uploadData(file.buffer, {
        blobHTTPHeaders: { blobContentType: file.mimetype },
    });
    return blobName;
};

export const uploadApplicationProfilePicture = (file: Express.Multer.File) =>
    uploadApplicationPicture(file, "profile");

export const uploadApplicationIdPicture = (file: Express.Multer.File) =>
    uploadApplicationPicture(file, "id");

const deleteApplicationPicture = async (blobName: string, type: "profile" | "id") => {
    const validName = type === "profile"
        ? /^applications\/profile\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(blobName)
        : /^applications\/(?:id\/)?[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(blobName);
    if (!validName) throw new Error(`Refusing to delete a blob outside the application ${type} picture namespace.`);
    const blobClient = containerClient.getBlockBlobClient(blobName);
    let lastError: unknown;

    for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
            await blobClient.deleteIfExists();
            return;
        } catch (error) {
            lastError = error;
            if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 200 * 2 ** attempt));
        }
    }

    throw lastError;
};

export const deleteApplicationProfilePicture = (blobName: string) =>
    deleteApplicationPicture(blobName, "profile");

export const deleteApplicationIdPicture = (blobName: string) =>
    deleteApplicationPicture(blobName, "id");

export const updateProfilePicture = async (blobName: string, file: Express.Multer.File) => {
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    
    await blockBlobClient.uploadData(file.buffer, {
        blobHTTPHeaders: {
            blobContentType: file.mimetype
        }
    });
    return blobName;
};

export const generateProfilePictureSASUrl = (blobName: string) => {
    const startTime = new Date(Date.now() - 5 * 60 * 1000); 
    const expiryTime = new Date(Date.now() + 30 * 60 * 1000);
    
    const sasToken = generateBlobSASQueryParameters(
        {
            containerName: env.AZURE_STORAGE_CONTAINER_NAME,
            blobName: blobName,
            permissions: BlobSASPermissions.parse("r"),
            startsOn: startTime,
            expiresOn: expiryTime
        },
        sharedKeyCredential
    ).toString();
    
    return `${containerClient.getBlockBlobClient(blobName).url}?${sasToken}`;
};