import * as React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ThemeProvider, createTheme } from "@mui/material/styles";

import AppToolbar from "./Header";

const mockNavigate = jest.fn();
const mockApiRequest = jest.fn();
let mockPathname = "/dataview";

jest.mock(
  "react-router-dom",
  () => ({
    __esModule: true,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: mockPathname }),
    Link: ({ to, children }: any) => (
      <a href={String(to)} data-testid="router-link">
        {children}
      </a>
    ),
  }),
  { virtual: true }
);

jest.mock("../../hooks/useFetch", () => ({
  __esModule: true,
  apiRequest: (...args: any[]) => mockApiRequest(...args),
}));

jest.mock("@mui/material/Drawer", () => ({
  __esModule: true,
  default: ({ open, children }: any) => (
    <div data-testid="mui-drawer" data-open={String(!!open)}>
      {open ? <div data-testid="mui-drawer-paper">{children}</div> : null}
    </div>
  ),
}));

jest.mock("../header_nav/HeaderNav", () => ({
  __esModule: true,
  default: () => <div data-testid="header-nav">HeaderNav</div>,
}));

jest.mock("../logout/Logout", () => ({
  __esModule: true,
  default: () => <button data-testid="logout-btn">Logout</button>,
}));

jest.mock("../NavContainer", () => ({
  __esModule: true,
  NavContainer: ({ children }: any) => <div data-testid="nav-container">{children}</div>,
}));

const mockUseSelector = jest.fn();
jest.mock("react-redux", () => ({
  __esModule: true,
  useSelector: (selector: any) => mockUseSelector(selector),
}));

const mockUseMediaQuery = jest.fn();
jest.mock("@mui/material", () => {
  const actual = jest.requireActual("@mui/material");
  return {
    ...actual,
    useMediaQuery: (...args: any[]) => mockUseMediaQuery(...args),
  };
});

const CONFIRMED_FILENAME = "Confirmed- Shingwauk (Wawanosh)";
const CONFIRMED_LOGO = "https://example.com/partner-logo.png";
const CONFIRMED_HTML = `<!DOCTYPE html>
<html>
  <head><title>Confirmed Shingwauk</title></head>
  <body>
    <p><strong>Confirmed Shingwauk content</strong></p>
    <p>Body paragraph from the logo content API.</p>
  </body>
</html>`;

function buildState(selectedFile: any = null, apiEntries: Record<string, any> = {}) {
  return {
    file: { selectedFile },
    api: { entries: apiEntries },
  };
}

function renderHeader(selectedFile: any, apiEntries: Record<string, any> = {}) {
  mockUseMediaQuery.mockReturnValue(false);
  mockUseSelector.mockImplementation((selector: any) =>
    selector(buildState(selectedFile, apiEntries))
  );
  return render(
    <ThemeProvider theme={createTheme()}>
      <AppToolbar />
    </ThemeProvider>
  );
}

function entriesFor(filename: string, config: Record<string, unknown>) {
  return { [`config_${filename}`]: { data: { config: { logo: CONFIRMED_LOGO, ...config } } } };
}

/** Every popup must show the selected file's logo, the API HTML and leave the route untouched. */
function assertPopupInvariants(dialog: HTMLElement, filename: string) {
  expect(within(dialog).getByAltText(`${filename} partner logo`)).toHaveAttribute(
    "src",
    CONFIRMED_LOGO
  );
  const frame = within(dialog).getByTitle(filename);
  const srcdoc = frame.getAttribute("srcdoc") || "";
  expect(srcdoc).toContain("<p>Body paragraph from the logo content API.</p>");
  expect(mockNavigate).not.toHaveBeenCalled();
}

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
  mockPathname = "/dataview";
});

describe("Confirmed Shingwauk partner content popup", () => {
  test("opens the popup in place when the confirmed Shingwauk partner logo is clicked", async () => {
    const file = { id: 42, filename: CONFIRMED_FILENAME };
    mockApiRequest.mockResolvedValue(CONFIRMED_HTML);
    renderHeader(file, entriesFor(CONFIRMED_FILENAME, {}));

    const logoButton = screen.getByRole("button", {
      name: `${CONFIRMED_FILENAME} content logo`,
    });
    expect(logoButton).toHaveAttribute("aria-haspopup", "dialog");

    fireEvent.click(logoButton);

    const dialog = await screen.findByRole("dialog", { name: CONFIRMED_FILENAME });
    expect(mockApiRequest).toHaveBeenCalledWith(expect.stringContaining("logo-content/42"), "GET");
    assertPopupInvariants(dialog, CONFIRMED_FILENAME);
  });

  test("case-insensitive and hyphenated Shingwauk filenames also open the popup", async () => {
    const filename = "confirmed - shingwauk records";
    mockApiRequest.mockResolvedValue(CONFIRMED_HTML);
    renderHeader({ id: 43, filename }, entriesFor(filename, {}));

    fireEvent.click(screen.getByRole("button", { name: `${filename} content logo` }));

    const dialog = await screen.findByRole("dialog", { name: filename });
    assertPopupInvariants(dialog, filename);
  });

  test("uses the popup even when the confirmed Shingwauk config has a logo_navigation_link", async () => {
    const file = { id: 42, filename: CONFIRMED_FILENAME };
    mockApiRequest.mockResolvedValue(CONFIRMED_HTML);
    renderHeader(
      file,
      entriesFor(CONFIRMED_FILENAME, { logo_navigation_link: "https://example.com/" })
    );

    expect(screen.queryByTestId("partner-logo-external-link")).not.toBeInTheDocument();
    const logoButton = screen.getByRole("button", {
      name: `${CONFIRMED_FILENAME} content logo`,
    });
    expect(logoButton).toHaveAttribute("aria-haspopup", "dialog");

    fireEvent.click(logoButton);

    const dialog = await screen.findByRole("dialog", { name: CONFIRMED_FILENAME });
    assertPopupInvariants(dialog, CONFIRMED_FILENAME);
  });

  test("repeated clicks while the content request is pending only call the API once", async () => {
    let resolveRequest: (value: string) => void = () => {};
    mockApiRequest.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolveRequest = resolve;
        })
    );
    renderHeader({ id: 42, filename: CONFIRMED_FILENAME }, entriesFor(CONFIRMED_FILENAME, {}));

    const logoButton = screen.getByRole("button", {
      name: `${CONFIRMED_FILENAME} content logo`,
    });
    fireEvent.click(logoButton);
    fireEvent.click(logoButton);
    fireEvent.click(logoButton);

    expect(mockApiRequest).toHaveBeenCalledTimes(1);
    resolveRequest(CONFIRMED_HTML);

    const dialog = await screen.findByRole("dialog", { name: CONFIRMED_FILENAME });
    assertPopupInvariants(dialog, CONFIRMED_FILENAME);
  });

  test("stays on the page without a popup when the confirmed Shingwauk content is empty", async () => {
    mockApiRequest.mockResolvedValue("");
    renderHeader({ id: 42, filename: CONFIRMED_FILENAME }, entriesFor(CONFIRMED_FILENAME, {}));

    const logoButton = screen.getByRole("button", {
      name: `${CONFIRMED_FILENAME} content logo`,
    });
    fireEvent.click(logoButton);

    await waitFor(() => expect(logoButton).not.toBeDisabled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test.each(["Some Other Shingwauk File", "Unconfirmed Shingwauk File"])(
    "keeps navigating unrelated file %s to /file-content instead of opening the popup",
    async (filename) => {
      mockApiRequest.mockResolvedValue("<html><body><p>Other content</p></body></html>");
      renderHeader({ id: 9, filename }, entriesFor(filename, {}));

      fireEvent.click(screen.getByRole("button", { name: `${filename} content logo` }));

      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith(
          "/file-content",
          expect.objectContaining({
            state: expect.objectContaining({ fileId: 9 }),
          })
        )
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    }
  );
});
