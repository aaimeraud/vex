"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { IDLE, Section, StatusLine, type Status } from "@/components/profile/settings-section";
import { Button } from "@/components/ui/button";
import {
  listPushDevices,
  removePushDevice,
  savePushDevice,
  sendTestPush,
  type SavedDevice,
} from "@/lib/push/actions";
import {
  currentPushSupport,
  currentSubscription,
  deviceOf,
  subscribeThisDevice,
  VAPID_PUBLIC_KEY,
} from "@/lib/push/browser";
import { INVALID_KEYS, type PushSupport } from "@/lib/push/device";
import { fr } from "@/lib/typography";

// The responder's notifications, device by device. Nothing asks for the
// permission until he presses « Activer sur cet appareil ».

const NO_ANSWER = fr("La demande n'est pas passée. Vérifie ta connexion, puis réessaie.");

// The support never changes while the page is open: nothing to subscribe to.
const noChanges = () => () => {};

export function NotificationsSection() {
  // null on the server, where there is no browser to ask.
  const support = useSyncExternalStore<PushSupport | null>(noChanges, currentPushSupport, () => null);
  const [devices, setDevices] = useState<SavedDevice[] | null>(null);
  // This browser's subscription endpoint, to tell « cet appareil » apart.
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(IDLE);

  useEffect(() => {
    let active = true;
    async function load() {
      const [listed, subscription] = await Promise.all([
        listPushDevices(),
        currentPushSupport() === "ready" ? currentSubscription() : Promise.resolve(null),
      ]);
      if (!active) return;
      if (listed.ok) setDevices(listed.devices);
      else setStatus({ kind: "error", message: listed.error });
      setThisEndpoint(subscription?.endpoint ?? null);
    }
    load().catch((error: unknown) => {
      console.error("loading the devices failed", error);
      if (active) setStatus({ kind: "error", message: NO_ANSWER });
    });
    return () => {
      active = false;
    };
  }, []);

  /** Reloads the list; returns false, with the error shown, if it failed. */
  async function reload(): Promise<boolean> {
    const listed = await listPushDevices();
    if (!listed.ok) {
      setStatus({ kind: "error", message: listed.error });
      return false;
    }
    setDevices(listed.devices);
    return true;
  }

  // Straight from the click: Safari only asks for the permission then.
  async function enable() {
    setStatus({ kind: "saving" });
    try {
      const subscription = await subscribeThisDevice();
      if (subscription === null) {
        setStatus({
          kind: "error",
          message: fr("Les notifications sont refusées. Autorise-les pour Vex dans les réglages de cet appareil."),
        });
        return;
      }
      const device = deviceOf(subscription);
      if (device === null) {
        setStatus({ kind: "error", message: INVALID_KEYS });
        return;
      }
      const saved = await savePushDevice(device);
      if (!saved.ok) {
        setStatus({ kind: "error", message: saved.error });
        return;
      }
      setThisEndpoint(subscription.endpoint);
      if (await reload()) setStatus({ kind: "done", message: fr("Notifications activées sur cet appareil.") });
    } catch (error) {
      console.error("subscribing failed", error);
      setStatus({ kind: "error", message: fr("L'abonnement n'a pas abouti. Réessaie dans un instant.") });
    }
  }

  async function remove(device: SavedDevice) {
    setStatus({ kind: "saving" });
    try {
      const removed = await removePushDevice(device.id);
      if (!removed.ok) {
        setStatus({ kind: "error", message: removed.error });
        return;
      }
      if (device.endpoint === thisEndpoint) {
        // The browser forgets it too, or the next launch would save it again.
        const subscription = await currentSubscription();
        await subscription?.unsubscribe();
        setThisEndpoint(null);
      }
      if (await reload()) setStatus({ kind: "done", message: fr("Appareil retiré.") });
    } catch (error) {
      console.error("removing the device failed", error);
      setStatus({ kind: "error", message: NO_ANSWER });
    }
  }

  async function test() {
    setStatus({ kind: "saving" });
    try {
      const sent = await sendTestPush();
      setStatus(
        sent.ok
          ? { kind: "done", message: fr("Notification envoyée. Elle arrive dans quelques secondes.") }
          : { kind: "error", message: sent.error },
      );
    } catch (error) {
      console.error("the test notification failed", error);
      setStatus({ kind: "error", message: NO_ANSWER });
    }
  }

  const saving = status.kind === "saving";
  const subscribedHere = thisEndpoint !== null && (devices ?? []).some((d) => d.endpoint === thisEndpoint);

  return (
    <Section title={fr("Notifications")}>
      <p className="text-meta text-muted-foreground">
        {fr("Une notification à chaque nouveau message, sur les appareils où tu l'actives.")}
      </p>
      <EnableHere
        support={support}
        subscribedHere={subscribedHere}
        disabled={saving || devices === null}
        onEnable={enable}
      />
      {devices !== null && devices.length > 0 && (
        <>
          <ul className="flex flex-col gap-1">
            {devices.map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-2 text-meta">
                <span className="truncate">
                  {device.deviceName}
                  {device.endpoint === thisEndpoint && (
                    <span className="text-muted-foreground"> · {fr("cet appareil")}</span>
                  )}
                </span>
                <Button variant="ghost" size="sm" disabled={saving} onClick={() => remove(device)}>
                  {fr("Retirer")}
                </Button>
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" className="self-start" disabled={saving} onClick={test}>
            {fr("Envoyer une notification de test")}
          </Button>
        </>
      )}
      <StatusLine status={status} />
    </Section>
  );
}

/** The button, or why there is none on this device. */
function EnableHere({
  support,
  subscribedHere,
  disabled,
  onEnable,
}: {
  support: PushSupport | null;
  subscribedHere: boolean;
  disabled: boolean;
  onEnable: () => void;
}) {
  if (support === null || subscribedHere) return null;
  if (support === "install-first") {
    return (
      <p className="text-meta">
        {fr(
          "Sur iPhone et iPad, les notifications passent par l'app installée : dans Safari, touche Partager, puis \"Sur l'écran d'accueil\". Ouvre Vex depuis son icône et reviens ici.",
        )}
      </p>
    );
  }
  if (support === "unsupported") {
    return <p className="text-meta">{fr("Ce navigateur ne reçoit pas de notifications.")}</p>;
  }
  if (VAPID_PUBLIC_KEY === "") {
    return <p className="text-meta">{fr("Les notifications ne sont pas encore configurées sur ce serveur.")}</p>;
  }
  return (
    <Button size="sm" className="self-start" disabled={disabled} onClick={onEnable}>
      {fr("Activer sur cet appareil")}
    </Button>
  );
}
