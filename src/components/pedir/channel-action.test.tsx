import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ChannelAction } from "@/components/pedir/channel-action";
import { OrderTrackingProvider } from "@/components/pedir/order-tracking-provider";
import { channels, type ChannelConfig } from "@/lib/landing-data";

describe("ChannelAction", () => {
  it("renders an accessible prototype button and shows a toast when the link is blank", async () => {
    const user = userEvent.setup();
    const channel = { ...channels[0], href: "" } satisfies ChannelConfig;

    render(
      <OrderTrackingProvider>
        <ChannelAction channel={channel} />
      </OrderTrackingProvider>
    );

    const button = screen.getByRole("button", { name: "Abrir iFood" });
    expect(button).not.toHaveAttribute("href");

    await user.click(button);

    expect(screen.getByTestId("prototype-toast")).toHaveTextContent(
      "Clique em iFood registrado"
    );
    expect(window.dataLayer?.at(-1)).toMatchObject({
      channel: "ifood",
      destinationConfigured: false,
      event: "Clique_iFood",
      source: "next",
    });
  });

  it("renders a tracked outbound link when a production href exists", async () => {
    const user = userEvent.setup();
    const channel = {
      ...channels[1],
      href: "https://example.com/keeta",
    } satisfies ChannelConfig;

    render(
      <OrderTrackingProvider>
        <ChannelAction channel={channel} />
      </OrderTrackingProvider>
    );

    const link = screen.getByRole("link", { name: "Abrir Keeta" });
    expect(link).toHaveAttribute("href", "https://example.com/keeta");
    expect(link).toHaveAttribute("target", "_blank");

    await user.click(link);

    expect(window.dataLayer?.at(-1)).toMatchObject({
      channel: "keeta",
      destinationConfigured: true,
      event: "Clique_Keeta",
      source: "next",
    });
    expect(screen.getByTestId("prototype-toast")).toBeEmptyDOMElement();
  });
});
