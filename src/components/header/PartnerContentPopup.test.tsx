import * as React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ThemeProvider, createTheme } from "@mui/material/styles";

import PartnerContentPopup, {
  buildPopupSrcdoc,
} from "../partner_content_popup/PartnerContentPopup";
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

const RSDIT_FILENAME = "RSDIT Summary for CSAA Oct 2025.docx";
const RSDIT_LOGO = "https://example.com/partner-trillium.png";
const RSDIT_HTML = `<!DOCTYPE html>
<html>
  <head><title>RSDIT Summary</title></head>
  <body>
    <p><strong>RSDIT Summary for CSAA</strong></p>
    <p>First paragraph of the summary.</p>
    <p>Second paragraph with a <a href="mailto:someone@example.com">contact</a>.</p>
  </body>
</html>`;

function buildState(selectedFile: any = null, apiEntries: Record<string, any> = {}) {
  return {
    file: { selectedFile },
    api: { entries: apiEntries },
  };
}

function renderWithTheme(ui: React.ReactElement) {
  const theme = createTheme();
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

function renderHeader(selectedFile: any, apiEntries: Record<string, any> = {}) {
  mockUseMediaQuery.mockReturnValue(false);
  mockUseSelector.mockImplementation((selector: any) =>
    selector(buildState(selectedFile, apiEntries))
  );
  return renderWithTheme(<AppToolbar />);
}

/**
 * Invariants every popup must satisfy: one logo centred on top, and a
 * justified scrollable content frame that keeps the API HTML unchanged.
 */
function assertPopupInvariants(dialog: HTMLElement, expectedHtml: string) {
  const images = within(dialog).getAllByRole("img");
  expect(images).toHaveLength(1);
  expect(images[0].parentElement).toHaveStyle({ textAlign: "center" });

  const frame = within(dialog).getByTitle(dialog.getAttribute("aria-label") as string);
  const srcdoc = frame.getAttribute("srcdoc") || "";
  expect(srcdoc).toContain(expectedHtml);
  expect(srcdoc).toContain("text-align: justify");

  const body = frame.parentElement as HTMLElement;
  expect(body.style.overflowY).toBe("scroll");
  expect(body.style.overflowX).toBe("hidden");
  expect(body.style.overscrollBehavior).toBe("contain");
  expect(body.style.scrollbarGutter).toBe("stable both-edges");
}

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
  mockPathname = "/dataview";
});

describe("buildPopupSrcdoc", () => {
  test("keeps the document HTML and injects the justified text styles", () => {
    const srcdoc = buildPopupSrcdoc(RSDIT_HTML);

    expect(srcdoc).toContain("<title>RSDIT Summary</title>");
    expect(srcdoc).toContain("<p><strong>RSDIT Summary for CSAA</strong></p>");
    expect(srcdoc).toContain("<p>First paragraph of the summary.</p>");
    expect(srcdoc).toContain('<a href="mailto:someone@example.com">contact</a>');
    expect(srcdoc).toContain("text-align: justify");
    expect(srcdoc.indexOf("<style>")).toBeLessThan(srcdoc.indexOf("</head>"));
  });

  test("wraps fragment HTML in a full document", () => {
    const srcdoc = buildPopupSrcdoc("<p>Just a paragraph</p>");

    expect(srcdoc).toContain("<p>Just a paragraph</p>");
    expect(srcdoc).toContain("<!DOCTYPE html>");
    expect(srcdoc).toContain("text-align: justify");
  });
});

describe("PartnerContentPopup", () => {
  const baseProps = {
    open: true,
    logoSrc: RSDIT_LOGO,
    logoAlt: `${RSDIT_FILENAME} partner logo`,
    dialogLabel: RSDIT_FILENAME,
    htmlContent: RSDIT_HTML,
  };

  test("renders one centred logo and the justified API content", () => {
    renderWithTheme(<PartnerContentPopup {...baseProps} onClose={jest.fn()} />);

    const dialog = screen.getByRole("dialog", { name: RSDIT_FILENAME });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByAltText(`${RSDIT_FILENAME} partner logo`)).toHaveAttribute(
      "src",
      RSDIT_LOGO
    );
    assertPopupInvariants(dialog, "<p>First paragraph of the summary.</p>");
  });

  test("closes with the X button", () => {
    const onClose = jest.fn();
    renderWithTheme(<PartnerContentPopup {...baseProps} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Close popup" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("closes with Escape", () => {
    const onClose = jest.fn();
    renderWithTheme(<PartnerContentPopup {...baseProps} onClose={onClose} />);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("closes on backdrop click but not on clicks inside the dialog", () => {
    const onClose = jest.fn();
    renderWithTheme(<PartnerContentPopup {...baseProps} onClose={onClose} />);

    fireEvent.click(screen.getByRole("dialog", { name: RSDIT_FILENAME }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("partner-content-popup-overlay"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("renders nothing while closed", () => {
    renderWithTheme(<PartnerContentPopup {...baseProps} open={false} onClose={jest.fn()} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Header RSDIT summary popup", () => {
  const rsditFile = { id: 501, filename: RSDIT_FILENAME };
  const rsditEntries = {
    [`config_${RSDIT_FILENAME}`]: { data: { config: { logo: RSDIT_LOGO } } },
  };

  test("clicking the RSDIT partner logo opens the popup in place with the document logo and text", async () => {
    mockApiRequest.mockResolvedValue(RSDIT_HTML);
    renderHeader(rsditFile, rsditEntries);

    const logoButton = screen.getByRole("button", {
      name: `${RSDIT_FILENAME} content logo`,
    });
    expect(logoButton).toHaveAttribute("aria-haspopup", "dialog");

    fireEvent.click(logoButton);

    const dialog = await screen.findByRole("dialog", { name: RSDIT_FILENAME });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockApiRequest).toHaveBeenCalledWith(
      expect.stringContaining("logo-content/501"),
      "GET"
    );

    expect(within(dialog).getByAltText(`${RSDIT_FILENAME} partner logo`)).toHaveAttribute(
      "src",
      RSDIT_LOGO
    );
    assertPopupInvariants(dialog, "<p>Second paragraph with a");
  });

  test("closes the RSDIT popup and returns the user to the page", async () => {
    mockApiRequest.mockResolvedValue(RSDIT_HTML);
    renderHeader(rsditFile, rsditEntries);

    fireEvent.click(
      screen.getByRole("button", { name: `${RSDIT_FILENAME} content logo` })
    );
    const dialog = await screen.findByRole("dialog", { name: RSDIT_FILENAME });

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("uses the popup even when the RSDIT config also has a logo_navigation_link", async () => {
    mockApiRequest.mockResolvedValue(RSDIT_HTML);
    renderHeader(rsditFile, {
      [`config_${RSDIT_FILENAME}`]: {
        data: { config: { logo: RSDIT_LOGO, logo_navigation_link: "https://example.com/" } },
      },
    });

    const logoButton = screen.getByRole("button", {
      name: `${RSDIT_FILENAME} content logo`,
    });
    fireEvent.click(logoButton);

    await screen.findByRole("dialog", { name: RSDIT_FILENAME });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("does not open the popup when the RSDIT content is empty", async () => {
    mockApiRequest.mockResolvedValue("");
    renderHeader(rsditFile, rsditEntries);

    const logoButton = screen.getByRole("button", {
      name: `${RSDIT_FILENAME} content logo`,
    });
    fireEvent.click(logoButton);

    await waitFor(() => expect(logoButton).not.toBeDisabled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("does not open the popup when the RSDIT content request fails", async () => {
    mockApiRequest.mockRejectedValue(new Error("not found"));
    renderHeader(rsditFile, rsditEntries);

    const logoButton = screen.getByRole("button", {
      name: `${RSDIT_FILENAME} content logo`,
    });
    fireEvent.click(logoButton);

    await waitFor(() => expect(logoButton).not.toBeDisabled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("keeps navigating to /file-content for other files", async () => {
    const otherFile = { id: 9, filename: "Some Other File" };
    const otherEntries = {
      "config_Some Other File": { data: { config: { logo: "https://example.com/other.png" } } },
    };
    mockApiRequest.mockResolvedValue("<html><body><p>Other file content</p></body></html>");
    renderHeader(otherFile, otherEntries);

    fireEvent.click(
      screen.getByRole("button", { name: "Some Other File content logo" })
    );

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith(
        "/file-content",
        expect.objectContaining({
          state: expect.objectContaining({
            htmlContent: "<html><body><p>Other file content</p></body></html>",
            fileId: 9,
          }),
        })
      )
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
