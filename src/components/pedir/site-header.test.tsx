import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "@/components/pedir/site-header";

describe("SiteHeader", () => {
  it("toggles solid state on scroll down and back up and tracks WhatsApp clicks", async () => {
    const user = userEvent.setup();

    render(<SiteHeader />);

    const header = screen.getByRole("banner");
    const whatsappLink = screen.getByRole("link", {
      name: "Chamar Buzz Café no WhatsApp",
    });

    expect(header).toHaveAttribute("data-solid", "false");
    expect(whatsappLink).toHaveTextContent("WhatsApp");
    expect(whatsappLink).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/5511917992193")
    );
    expect(whatsappLink).toHaveAttribute(
      "href",
      expect.stringContaining("Avaliei%20meu%20pedido")
    );
    expect(whatsappLink).toHaveAttribute("data-event", "Clique_WhatsApp");
    expect(whatsappLink).toHaveAttribute("target", "_blank");
    expect(whatsappLink.querySelector("img")).toHaveAttribute(
      "src",
      expect.stringContaining("whatsapp-logo.svg")
    );

    await user.click(whatsappLink);
    expect(window.dataLayer?.at(-1)).toMatchObject({
      channel: "whatsapp",
      destinationConfigured: true,
      event: "Clique_WhatsApp",
      source: "next",
    });

    window.scrollY = 80;
    fireEvent.scroll(window);
    expect(header).toHaveAttribute("data-solid", "true");

    window.scrollY = 10;
    fireEvent.scroll(window);
    expect(header).toHaveAttribute("data-solid", "false");
  });
});
