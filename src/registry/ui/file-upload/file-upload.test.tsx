import * as React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Field, FieldDescription, FieldLabel } from "@/registry/ui/field";
import {
  AvatarFileUpload,
  CompactFileUpload,
  DocumentFileUpload,
  FileUpload,
  GalleryFileUpload,
  clampPercent,
  defaultResultValue,
  fileKey,
  formatBytes,
  getOverallStatus,
  matchesAccept,
  parseAccept,
  validateFiles,
  type UploadItem,
  type Uploader,
} from "./index";

const MB = 1024 * 1024;

/** A File with a given byte size and a fixed lastModified (so equal args are duplicates). */
function makeFile(name: string, size = 10, type = "text/plain", lastModified = 1_000) {
  return new File(["x".repeat(size)], name, { type, lastModified });
}

interface Deferred {
  promise: Promise<unknown>;
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}
function deferred(): Deferred {
  let resolve: Deferred["resolve"] = () => {};
  let reject: Deferred["reject"] = () => {};
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** An uploader whose every call is held until the test settles it. */
function controlledUploader() {
  const calls: {
    file: File;
    signal: AbortSignal;
    onProgress: (percent: number) => void;
    d: Deferred;
  }[] = [];
  const uploader: Uploader<string> = (file, { signal, onProgress }) => {
    const d = deferred();
    calls.push({ file, signal, onProgress, d });
    return d.promise as Promise<string>;
  };
  return { uploader, calls };
}

// jsdom has no DataTransfer: a minimal stand-in with the parts the component uses.
class FakeDataTransfer {
  static instances: FakeDataTransfer[] = [];
  private list: File[] = [];
  constructor() {
    FakeDataTransfer.instances.push(this);
  }
  static last() {
    return Array.from(FakeDataTransfer.instances.at(-1)?.files ?? []).map((f) => f.name);
  }
  items = { add: (file: File) => void this.list.push(file) };
  get files() {
    return this.list as unknown as FileList;
  }
}

function inputOf(container: HTMLElement) {
  return must(container.querySelector<HTMLInputElement>('input[type="file"]'), "file input");
}

beforeEach(() => {
  FakeDataTransfer.instances = [];
  vi.stubGlobal("DataTransfer", FakeDataTransfer);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/* =================================================================================================
 * Pure helpers
 * ===============================================================================================*/

describe("formatBytes", () => {
  it("formats with Intl units", () => {
    expect(formatBytes(5 * MB, "en-US")).toBe("5 MB");
    expect(formatBytes(1536, "en-US")).toBe("1.5 kB");
    expect(formatBytes(0, "en-US")).toBe("0 byte");
    expect(formatBytes(900, "en-US")).toMatch(/900/);
    expect(formatBytes(3 * 1024 ** 3, "en-US")).toBe("3 GB");
  });
  it("is safe for NaN, negative and infinite values", () => {
    expect(formatBytes(Number.NaN, "en-US")).toMatch(/^0/);
    expect(formatBytes(-5, "en-US")).toMatch(/^0/);
    expect(formatBytes(Number.POSITIVE_INFINITY, "en-US")).toMatch(/^0/);
  });
  it("falls back for a bad locale", () => {
    expect(formatBytes(2 * MB, "not a locale!!")).toMatch(/2/);
  });
});

describe("accept matching", () => {
  it("parses tokens", () => {
    expect(parseAccept(" Image/* , .PDF ,, ")).toEqual(["image/*", ".pdf"]);
    expect(parseAccept(undefined)).toEqual([]);
    expect(parseAccept("")).toEqual([]);
  });
  it("matches MIME, wildcard and extension, case-insensitively", () => {
    const png = makeFile("a.PNG", 1, "image/png");
    expect(matchesAccept(png, "image/*")).toBe(true);
    expect(matchesAccept(png, "image/png")).toBe(true);
    expect(matchesAccept(png, ".png")).toBe(true);
    expect(matchesAccept(png, "application/pdf, .pdf")).toBe(false);
    expect(matchesAccept(png, undefined)).toBe(true);
    expect(matchesAccept(makeFile("noext", 1, ""), "image/*")).toBe(false);
    expect(matchesAccept(makeFile("data.csv", 1, ""), ".csv")).toBe(true);
    expect(matchesAccept(makeFile("a.png", 1, "image/png"), "image/pngx")).toBe(false);
  });
});

describe("validateFiles", () => {
  it("reports a size message with Intl units", () => {
    const { accepted, rejected } = validateFiles([makeFile("photo.png", 6 * MB, "image/png")], {
      maxSize: 5 * MB,
      locale: "en-US",
      multiple: true,
    });
    expect(accepted).toEqual([]);
    expect(rejected[0]?.code).toBe("too-large");
    expect(rejected[0]?.message).toBe("photo.png is larger than 5 MB.");
  });

  it("rejects too small, wrong type, duplicates and too many (with reasons)", () => {
    const a = makeFile("a.txt", 5);
    const result = validateFiles(
      [
        makeFile("tiny.txt", 1),
        makeFile("b.gif", 100, "image/gif"),
        a,
        makeFile("a.txt", 5),
        makeFile("c.txt", 5, "text/plain", 2_000),
        makeFile("d.txt", 5, "text/plain", 3_000),
      ],
      { minSize: 2, accept: "text/*", maxFiles: 2, multiple: true, locale: "en-US" },
    );
    expect(result.accepted.map((f) => f.name)).toEqual(["a.txt", "c.txt"]);
    expect(result.rejected.map((r) => [r.file.name, r.code])).toEqual([
      ["tiny.txt", "too-small"],
      ["b.gif", "invalid-type"],
      ["a.txt", "duplicate"],
      ["d.txt", "too-many"],
    ]);
    expect(result.rejected[1]?.message).toContain("text/*");
    expect(result.rejected[3]?.message).toContain("up to 2 files");
  });

  it("counts existing files toward maxFiles and dedupes against them", () => {
    const existing = [makeFile("a.txt", 5)];
    const { accepted, rejected } = validateFiles(
      [makeFile("a.txt", 5), makeFile("b.txt", 5, "text/plain", 2)],
      { existing, maxFiles: 2, multiple: true },
    );
    expect(accepted.map((f) => f.name)).toEqual(["b.txt"]);
    expect(rejected.map((r) => r.code)).toEqual(["duplicate"]);
    const full = validateFiles([makeFile("z.txt", 5, "text/plain", 9)], {
      existing: [makeFile("a.txt", 5), makeFile("b.txt", 5, "text/plain", 2)],
      maxFiles: 2,
      multiple: true,
    });
    expect(full.rejected[0]?.code).toBe("too-many");
  });

  it("single mode takes the first file (replacing the current one)", () => {
    const { accepted, rejected } = validateFiles([makeFile("a.txt"), makeFile("b.txt", 5)], {
      existing: [makeFile("a.txt")],
    });
    expect(accepted.map((f) => f.name)).toEqual(["a.txt"]);
    expect(rejected.map((r) => r.code)).toEqual(["too-many"]);
  });

  it("ignores invalid limits and handles empty input", () => {
    const file = makeFile("a.txt", 50);
    const result = validateFiles([file], {
      maxSize: Number.NaN,
      minSize: -3,
      maxFiles: 0,
      multiple: true,
    });
    expect(result.accepted).toEqual([file]);
    expect(validateFiles([], {})).toEqual({ accepted: [], rejected: [] });
  });

  it("never returns duplicate or lost files (invariant)", () => {
    const files = Array.from({ length: 20 }, (_, i) =>
      makeFile(`f${i % 7}.txt`, 5, "text/plain", i % 7),
    );
    const { accepted, rejected } = validateFiles(files, { multiple: true });
    expect(accepted.length + rejected.length).toBe(files.length);
    expect(new Set(accepted.map(fileKey)).size).toBe(accepted.length);
  });
});

describe("small helpers", () => {
  it("getOverallStatus", () => {
    const item = (status: UploadItem["status"]): UploadItem => ({
      id: status,
      file: makeFile(status),
      status,
      progress: 0,
    });
    expect(getOverallStatus([])).toBe("idle");
    expect(getOverallStatus([item("success"), item("success")])).toBe("success");
    expect(getOverallStatus([item("success"), item("error")])).toBe("error");
    expect(getOverallStatus([item("error"), item("uploading")])).toBe("uploading");
    expect(getOverallStatus([item("queued")])).toBe("uploading");
    expect(getOverallStatus([item("idle")])).toBe("idle");
  });
  it("defaultResultValue", () => {
    const base = { id: "1", file: makeFile("a.txt"), status: "success", progress: 100 } as const;
    expect(defaultResultValue({ ...base, result: "abc" })).toBe("abc");
    expect(defaultResultValue({ ...base, result: 12 })).toBe("12");
    expect(defaultResultValue({ ...base, result: { id: "x1" } })).toBe("x1");
    expect(defaultResultValue({ ...base, result: { url: "/u" } })).toBe("/u");
    expect(defaultResultValue(base)).toBe("a.txt");
  });
  it("clampPercent", () => {
    expect(clampPercent(150)).toBe(100);
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(clampPercent(42.5)).toBe(42.5);
  });
});

/* =================================================================================================
 * Picker, keyboard, drag & drop, paste
 * ===============================================================================================*/

describe("FileUpload selection", () => {
  it("is a real, labelled file input; clicking the dropzone opens the picker", async () => {
    const user = userEvent.setup();
    const { container } = render(<FileUpload />);
    const input = inputOf(container);
    const onClick = vi.fn();
    input.addEventListener("click", onClick);
    expect(input).toHaveAccessibleName(/drag files here/i);
    await user.click(screen.getByText(/drag files here/i));
    expect(onClick).toHaveBeenCalled();
  });

  it("Enter and Space on the focused input open the picker (and Tab reaches it)", async () => {
    const user = userEvent.setup();
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const { container } = render(<FileUpload />);
    await user.tab();
    expect(inputOf(container)).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(click).toHaveBeenCalledTimes(1);
    await user.keyboard(" ");
    expect(click).toHaveBeenCalledTimes(2);
  });

  it("adds picked files to the list and keeps them in the native input (DataTransfer)", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(<FileUpload multiple name="docs" onValueChange={onValueChange} />);
    const input = inputOf(container);
    expect(input).toHaveAttribute("name", "docs");
    await user.upload(input, [makeFile("a.txt"), makeFile("b.txt", 20, "text/plain", 2)]);
    expect(screen.getByText("a.txt")).toBeInTheDocument();
    expect(screen.getByText("b.txt")).toBeInTheDocument();
    expect(onValueChange).toHaveBeenLastCalledWith([expect.any(File), expect.any(File)]);
    await user.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(screen.queryByText("a.txt")).not.toBeInTheDocument();
    expect(onValueChange).toHaveBeenLastCalledWith([expect.objectContaining({ name: "b.txt" })]);
    expect(screen.getByRole("status")).toHaveTextContent("a.txt removed.");
  });

  it("single mode replaces the file", async () => {
    const user = userEvent.setup();
    const { container } = render(<FileUpload />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    await user.upload(inputOf(container), makeFile("b.txt", 5, "text/plain", 3));
    expect(screen.queryByText("a.txt")).not.toBeInTheDocument();
    expect(screen.getByText("b.txt")).toBeInTheDocument();
  });

  it("lists rejected files with reasons and calls onReject", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onReject = vi.fn();
    const { container } = render(
      <FileUpload multiple maxSize={5 * MB} accept="image/*" locale="en-US" onReject={onReject} />,
    );
    await user.upload(inputOf(container), [
      makeFile("photo.png", 6 * MB, "image/png"),
      makeFile("notes.txt", 10, "text/plain", 2),
      makeFile("ok.png", 10, "image/png", 3),
    ]);
    const rejected = screen
      .getByText(/some files were not added/i)
      .closest('[data-slot="file-upload-rejections"]');
    expect(within(must(rejected)).getByText("photo.png is larger than 5 MB.")).toBeInTheDocument();
    expect(
      within(must(rejected)).getByText(/notes\.txt isn't an accepted file type/),
    ).toBeInTheDocument();
    expect(onReject).toHaveBeenCalledWith([
      expect.objectContaining({ code: "too-large" }),
      expect.objectContaining({ code: "invalid-type" }),
    ]);
    expect(screen.getByText("ok.png")).toBeInTheDocument();
    // Messages are overridable.
  });

  it("overrides messages (i18n)", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FileUpload
        maxSize={5}
        messages={{ tooLarge: (name, max) => `${name} ist größer als ${max}.` }}
        locale="de-DE"
      />,
    );
    await user.upload(inputOf(container), makeFile("a.txt", 50));
    expect(screen.getByText("a.txt ist größer als 5 Byte.")).toBeInTheDocument();
  });

  it("dedupes identical files", async () => {
    const user = userEvent.setup();
    const { container } = render(<FileUpload multiple />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    await user.upload(inputOf(container), makeFile("a.txt"));
    expect(screen.getAllByText("a.txt")).toHaveLength(1);
    expect(screen.getByText("a.txt was already added.")).toBeInTheDocument();
  });

  it("drag over state survives dragleave from child elements (no flicker) and drop adds files", () => {
    const { container } = render(<FileUpload multiple />);
    const zone = must(container.querySelector('[data-slot="file-upload-dropzone"]'), "dropzone");
    const child = must(zone.querySelector('[data-slot="file-upload-text"]'), "child");
    const dataTransfer = { types: ["Files"], files: [makeFile("d.txt")] };
    fireEvent.dragEnter(zone, { dataTransfer });
    expect(zone).toHaveAttribute("data-dragging");
    fireEvent.dragEnter(child, { dataTransfer });
    fireEvent.dragLeave(zone, { dataTransfer });
    expect(zone).toHaveAttribute("data-dragging");
    fireEvent.dragLeave(child, { dataTransfer });
    expect(zone).not.toHaveAttribute("data-dragging");
    fireEvent.dragEnter(zone, { dataTransfer });
    fireEvent.drop(zone, { dataTransfer });
    expect(zone).not.toHaveAttribute("data-dragging");
    expect(screen.getByText("d.txt")).toBeInTheDocument();
  });

  it("ignores non-file drags and drops while disabled", () => {
    const { container } = render(<FileUpload disabled />);
    const zone = must(container.querySelector('[data-slot="file-upload-dropzone"]'), "dropzone");
    fireEvent.dragEnter(zone, { dataTransfer: { types: ["text/plain"], files: [] } });
    expect(zone).not.toHaveAttribute("data-dragging");
    fireEvent.drop(zone, { dataTransfer: { types: ["Files"], files: [makeFile("x.txt")] } });
    expect(screen.queryByText("x.txt")).not.toBeInTheDocument();
    expect(inputOf(container)).toBeDisabled();
  });

  it("pastes images only when opted in", () => {
    const image = makeFile("shot.png", 10, "image/png");
    const { container, unmount } = render(<FileUpload />);
    const root = must(container.querySelector('[data-slot="file-upload"]'), "root");
    fireEvent.paste(root, { clipboardData: { files: [image] } });
    expect(screen.queryByText("shot.png")).not.toBeInTheDocument();
    unmount();

    const second = render(<FileUpload pasteImages />);
    const zone = must(second.container.querySelector('[data-slot="file-upload"]'), "root");
    fireEvent.paste(zone, { clipboardData: { files: [makeFile("note.txt")] } });
    expect(screen.queryByText("note.txt")).not.toBeInTheDocument();
    fireEvent.paste(zone, { clipboardData: { files: [image] } });
    expect(screen.getByText("shot.png")).toBeInTheDocument();
  });

  it('pasteImages="document" listens on the page and cleans up', () => {
    const { unmount } = render(<FileUpload pasteImages="document" />);
    fireEvent.paste(document, { clipboardData: { files: [makeFile("p.png", 4, "image/png")] } });
    expect(screen.getByText("p.png")).toBeInTheDocument();
    unmount();
    fireEvent.paste(document, { clipboardData: { files: [makeFile("q.png", 4, "image/png")] } });
    expect(screen.queryByText("q.png")).not.toBeInTheDocument();
  });
});

/* =================================================================================================
 * Object URLs
 * ===============================================================================================*/

describe("object URLs", () => {
  let n = 0;
  let create: ReturnType<typeof vi.fn>;
  let revoke: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    n = 0;
    create = vi.fn(() => `blob:mock-${++n}`);
    revoke = vi.fn();
    URL.createObjectURL = create as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = revoke as unknown as typeof URL.revokeObjectURL;
  });

  it("creates thumbnails only for images and revokes them on remove", async () => {
    const user = userEvent.setup();
    const { container } = render(<FileUpload multiple />);
    await user.upload(inputOf(container), [
      makeFile("a.png", 10, "image/png"),
      makeFile("b.txt", 10, "text/plain", 2),
    ]);
    expect(create).toHaveBeenCalledTimes(1);
    expect(container.querySelector("img")).toHaveAttribute("src", "blob:mock-1");
    await user.click(screen.getByRole("button", { name: "Remove a.png" }));
    expect(revoke).toHaveBeenCalledWith("blob:mock-1");
    expect(create.mock.calls.length).toBe(revoke.mock.calls.length);
  });

  it("revokes every URL on unmount", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<FileUpload multiple />);
    await user.upload(inputOf(container), [
      makeFile("a.png", 10, "image/png"),
      makeFile("b.png", 10, "image/png", 2),
    ]);
    expect(create).toHaveBeenCalledTimes(2);
    unmount();
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it("revokes the old preview when a single-file avatar is replaced", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<AvatarFileUpload />);
    await user.upload(inputOf(container), makeFile("a.png", 10, "image/png"));
    await user.upload(inputOf(container), makeFile("b.png", 10, "image/png", 2));
    expect(revoke).toHaveBeenCalledWith("blob:mock-1");
    unmount();
    expect(revoke.mock.calls.length).toBe(create.mock.calls.length);
  });

  it("gallery tiles revoke on remove and unmount", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<GalleryFileUpload />);
    await user.upload(inputOf(container), [
      makeFile("a.png", 10, "image/png"),
      makeFile("b.png", 10, "image/png", 2),
    ]);
    const created = create.mock.calls.length;
    expect(created).toBeGreaterThanOrEqual(2);
    await user.click(screen.getByRole("button", { name: "Remove a.png" }));
    unmount();
    expect(revoke.mock.calls.length).toBe(create.mock.calls.length);
  });
});

/* =================================================================================================
 * Uploader: queue, progress, cancel, retry, unmount
 * ===============================================================================================*/

describe("uploader", () => {
  it("limits concurrency and starts the next file when a slot frees up", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const { container } = render(<FileUpload multiple uploader={uploader} concurrency={2} />);
    await user.upload(inputOf(container), [
      makeFile("a.txt", 5, "text/plain", 1),
      makeFile("b.txt", 5, "text/plain", 2),
      makeFile("c.txt", 5, "text/plain", 3),
    ]);
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(screen.getByText("Waiting…")).toBeInTheDocument();
    await act(async () => {
      must(calls[0]).d.resolve("id-a");
    });
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(must(calls[2]).file.name).toBe("c.txt");
    expect(calls.filter((c) => !c.signal.aborted)).toHaveLength(3);
  });

  it("reports progress through a progressbar and the overall state", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const { container } = render(<FileUpload uploader={uploader} />);
    const root = must(container.querySelector('[data-slot="file-upload"]'), "root");
    await user.upload(inputOf(container), makeFile("a.txt"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(root).toHaveAttribute("data-state", "uploading");
    act(() => must(calls[0]).onProgress(40));
    expect(screen.getByRole("progressbar", { name: "Uploading a.txt" })).toHaveAttribute(
      "aria-valuenow",
      "40",
    );
    act(() => must(calls[0]).onProgress(900)); // clamped
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    await act(async () => must(calls[0]).d.resolve("done"));
    await waitFor(() => expect(root).toHaveAttribute("data-state", "success"));
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("a.txt uploaded.");
  });

  it("cancel aborts the signal and shows a canceled state that can be retried", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const { container } = render(<FileUpload uploader={uploader} />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    await waitFor(() => expect(calls).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Cancel upload of a.txt" }));
    expect(must(calls[0]).signal.aborted).toBe(true);
    expect(screen.getByText("Canceled")).toBeInTheDocument();
    // A late resolve after cancel is ignored.
    await act(async () => must(calls[0]).d.resolve("late"));
    expect(screen.getByText("Canceled")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry upload of a.txt" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(must(calls[1]).signal.aborted).toBe(false);
  });

  it("shows the failure, announces it, and retry uploads again", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const { container } = render(<FileUpload uploader={uploader} />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => must(calls[0]).d.reject(new Error("Server said no")));
    await waitFor(() => expect(screen.getByText("Server said no")).toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("a.txt failed to upload.");
    await user.click(screen.getByRole("button", { name: "Retry upload of a.txt" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(async () => must(calls[1]).d.resolve("ok"));
    await waitFor(() => expect(screen.getByText(/Uploaded/)).toBeInTheDocument());
  });

  it("removing an uploading file aborts it", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const { container } = render(<DocumentFileUpload uploader={uploader} />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    await waitFor(() => expect(calls).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Cancel upload of a.txt" }));
    await user.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(must(calls[0]).signal.aborted).toBe(true);
    expect(screen.queryByText("a.txt")).not.toBeInTheDocument();
  });

  it("unmount aborts in-flight uploads and never sets state afterwards", async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { uploader, calls } = controlledUploader();
    const { container, unmount } = render(<FileUpload multiple uploader={uploader} />);
    await user.upload(inputOf(container), [
      makeFile("a.txt", 5, "text/plain", 1),
      makeFile("b.txt", 5, "text/plain", 2),
    ]);
    await waitFor(() => expect(calls).toHaveLength(2));
    unmount();
    expect(calls.every((c) => c.signal.aborted)).toBe(true);
    await act(async () => {
      must(calls[0]).onProgress(50);
      must(calls[0]).d.resolve("late");
      must(calls[1]).d.reject(new Error("late failure"));
    });
    expect(error).not.toHaveBeenCalled();
  });

  it("calls onUploadingChange when the running flag flips", async () => {
    const user = userEvent.setup();
    const onUploadingChange = vi.fn();
    const { uploader, calls } = controlledUploader();
    const { container } = render(
      <FileUpload uploader={uploader} onUploadingChange={onUploadingChange} />,
    );
    await user.upload(inputOf(container), makeFile("a.txt"));
    await waitFor(() => expect(onUploadingChange).toHaveBeenCalledWith(true));
    await act(async () => must(calls[0]).d.resolve("x"));
    await waitFor(() => expect(onUploadingChange).toHaveBeenLastCalledWith(false));
  });

  it("blocks native submit while uploading (blockSubmit) and submits result ids as hidden inputs", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      return Array.from(new FormData(event.currentTarget).getAll("attachments"));
    });
    const { container } = render(
      <form onSubmit={onSubmit}>
        <FileUpload multiple name="attachments" uploader={uploader} />
        <button type="submit">send</button>
      </form>,
    );
    const input = inputOf(container);
    expect(input).not.toHaveAttribute("name");
    await user.upload(input, [
      makeFile("a.txt", 5, "text/plain", 1),
      makeFile("b.txt", 5, "text/plain", 2),
    ]);
    await waitFor(() => expect(calls).toHaveLength(2));
    await waitFor(() => expect(input.validity.valid).toBe(false));
    expect(input.validationMessage).toMatch(/wait for uploads/i);
    await act(async () => {
      must(calls[0]).d.resolve({ id: "srv-1" });
      must(calls[1]).d.resolve("srv-2");
    });
    await waitFor(() => expect(input.validity.valid).toBe(true));
    const form = must(container.querySelector("form"));
    expect(Array.from(new FormData(form).getAll("attachments"))).toEqual(["srv-1", "srv-2"]);
  });

  it("can opt out of blocking submit", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const { container } = render(<FileUpload uploader={uploader} blockSubmit={false} />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(inputOf(container).validity.valid).toBe(true);
  });

  it("required with an uploader is satisfied by a finished upload", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const { container } = render(<FileUpload required uploader={uploader} />);
    const input = inputOf(container);
    expect(input).not.toHaveAttribute("required");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input.validity.valid).toBe(false);
    await user.upload(input, makeFile("a.txt"));
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => must(calls[0]).d.resolve("ok"));
    await waitFor(() => expect(input.validity.valid).toBe(true));
  });

  it("controlled items: the consumer owns the list", async () => {
    const user = userEvent.setup();
    const { uploader, calls } = controlledUploader();
    const seen: UploadItem[][] = [];
    function Controlled() {
      const [items, setItems] = React.useState<UploadItem[]>([]);
      return (
        <FileUpload
          uploader={uploader}
          multiple
          items={items}
          onItemsChange={(next) => {
            seen.push(next);
            setItems(next);
          }}
        />
      );
    }
    const { container } = render(<Controlled />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(seen.at(-1)?.[0]?.status).toBe("uploading");
    await act(async () => must(calls[0]).d.resolve("id"));
    await waitFor(() => expect(seen.at(-1)?.[0]?.status).toBe("success"));
    expect(seen.at(-1)?.[0]?.result).toBe("id");
  });
});

/* =================================================================================================
 * Forms: Field, FormData, React Hook Form
 * ===============================================================================================*/

describe("forms", () => {
  it("Field label opens the picker via the real input, and describedby / invalid are wired", () => {
    render(
      <Field error="Attach a file" required>
        <FieldLabel>Résumé</FieldLabel>
        <FileUpload name="cv" />
        <FieldDescription>PDF only</FieldDescription>
      </Field>,
    );
    const input = screen.getByLabelText(/résumé/i, { selector: "input" });
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby");
    expect(input).toBeRequired();
    const onClick = vi.fn();
    input.addEventListener("click", onClick);
    fireEvent.click(screen.getByText(/résumé/i));
    expect(onClick).toHaveBeenCalled();
  });

  it("without an uploader the selected files are in the native input (FormData source)", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <form>
        <FileUpload name="files" multiple />
      </form>,
    );
    const input = inputOf(container);
    await user.upload(input, [makeFile("a.txt"), makeFile("b.txt", 5, "text/plain", 2)]);
    expect(FakeDataTransfer.last()).toEqual(["a.txt", "b.txt"]);
    await user.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(FakeDataTransfer.last()).toEqual(["b.txt"]);
  });

  it("rejected files are not left in the native input", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { container } = render(<FileUpload name="files" multiple accept="image/*" />);
    await user.upload(inputOf(container), makeFile("a.txt"));
    // The picked (rejected) file was replaced by the accepted list: empty.
    expect(FakeDataTransfer.last()).toEqual([]);
  });

  it("works with React Hook Form Controller (value / onChange, reset clears the list)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Form() {
      const { control, handleSubmit, reset } = useForm<{ docs: File[] }>({
        defaultValues: { docs: [] },
      });
      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Controller
            control={control}
            name="docs"
            render={({ field }) => (
              <FileUpload
                multiple
                name={field.name}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
              />
            )}
          />
          <button type="submit">save</button>
          <button type="button" onClick={() => reset()}>
            reset
          </button>
        </form>
      );
    }
    const { container } = render(<Form />);
    await user.upload(inputOf(container), [
      makeFile("a.txt"),
      makeFile("b.txt", 5, "text/plain", 2),
    ]);
    await user.click(screen.getByRole("button", { name: "save" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect((onSubmit.mock.calls[0]?.[0] as { docs: File[] }).docs.map((f: File) => f.name)).toEqual(
      ["a.txt", "b.txt"],
    );
    await user.click(screen.getByRole("button", { name: "reset" }));
    await waitFor(() => expect(screen.queryByText("a.txt")).not.toBeInTheDocument());
  });
});

/* =================================================================================================
 * Variants + axe
 * ===============================================================================================*/

describe("variants", () => {
  it("compact: button-only with removable chips", async () => {
    const user = userEvent.setup();
    const { container } = render(<CompactFileUpload>Attach</CompactFileUpload>);
    await user.upload(inputOf(container), makeFile("a.txt"));
    expect(screen.getByText("a.txt")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(screen.queryByText("a.txt")).not.toBeInTheDocument();
  });

  it("avatar: shows the current image, then the new file; remove clears it", async () => {
    const user = userEvent.setup();
    URL.createObjectURL = vi.fn(() => "blob:avatar");
    URL.revokeObjectURL = vi.fn();
    const { container } = render(<AvatarFileUpload src="/me.png" alt="Me" />);
    expect(screen.getByAltText("Me")).toHaveAttribute("src", "/me.png");
    expect(screen.getByText("Replace")).toBeInTheDocument();
    await user.upload(inputOf(container), makeFile("new.png", 10, "image/png"));
    await waitFor(() =>
      expect(container.querySelector("img")).toHaveAttribute("src", "blob:avatar"),
    );
    await user.click(screen.getByRole("button", { name: "Remove new.png" }));
    expect(container.querySelector("img")).toHaveAttribute("src", "/me.png");
  });

  it("gallery: add tile disables at maxFiles", async () => {
    const user = userEvent.setup();
    URL.createObjectURL = vi.fn(() => "blob:g");
    URL.revokeObjectURL = vi.fn();
    const { container } = render(<GalleryFileUpload maxFiles={1} />);
    await user.upload(inputOf(container), makeFile("a.png", 10, "image/png"));
    expect(inputOf(container)).toBeDisabled();
  });

  it("have no axe violations (base, list, uploading, rejected, every variant)", async () => {
    const user = userEvent.setup();
    const { uploader } = controlledUploader();
    URL.createObjectURL = vi.fn(() => "blob:axe");
    URL.revokeObjectURL = vi.fn();
    const { container } = render(
      <div>
        <Field>
          <FieldLabel>Base</FieldLabel>
          <FileUpload multiple maxSize={10} />
        </Field>
        <Field>
          <FieldLabel>Uploading</FieldLabel>
          <FileUpload multiple uploader={uploader} />
        </Field>
        <CompactFileUpload aria-label="Compact root" />
        <AvatarFileUpload src="/me.png" alt="Me" />
        <GalleryFileUpload />
        <DocumentFileUpload multiple uploader={uploader} />
      </div>,
    );
    const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]'));
    expect(inputs).toHaveLength(6);
    await user.upload(must(inputs[0]), [
      makeFile("big.txt", 50),
      makeFile("ok.txt", 5, "text/plain", 2),
    ]);
    await user.upload(must(inputs[1]), makeFile("u.png", 5, "image/png"));
    await user.upload(must(inputs[2]), makeFile("c.txt", 5, "text/plain", 3));
    await user.upload(must(inputs[3]), makeFile("me2.png", 5, "image/png", 4));
    await user.upload(must(inputs[4]), makeFile("g.png", 5, "image/png", 5));
    await user.upload(must(inputs[5]), makeFile("d.txt", 5, "text/plain", 6));
    await expectNoAxeViolations(container);
  });
});
