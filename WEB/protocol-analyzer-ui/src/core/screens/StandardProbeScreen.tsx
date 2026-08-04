import type { ComponentChildren } from "preact";
import { useEffect, useReducer, useState } from "preact/hooks";
import { Card } from "../components/Card";
import { Toggle } from "../components/Toggle";
import { useDraft } from "../hooks/useDraft";
import type { ProbeScreenProps } from "../probes/ProbeRepository";
import type { StandardProbe } from "../probes/standardProbe";
import { CommandType, type AnalyzerRuntime } from "../system/analyzerRuntime";
import { I2CChannel, UartChannel, UartParity } from "../probes/channel";

type ProbeTab = "general" | "decoders";

type Draft<T extends object> = ReturnType<typeof useDraft<T>>;

const BAUD_OPTIONS = [
  "Automatic",
  "9600",
  "19200",
  "38400",
  "57600",
  "115200",
  "230400",
  "460800",
  "921600",
];

const PARITY_OPTIONS: { value: UartParity; label: string }[] = [
  { value: UartParity.None, label: "None" },
  { value: UartParity.Odd, label: "Odd" },
  { value: UartParity.Even, label: "Even" },
];

const DATA_BIT_OPTIONS: UartChannel["dataBitCount"][] = [5, 6, 7, 8, 9];

function baudLabel(baud: number): string {
  return baud > 0 ? String(baud) : "Automatic";
}

function parseBaud(input: string): number {
  const value = Number(input.trim());
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

export function StandardProbeScreen({ probe, runtime }: ProbeScreenProps) {
  const standardProbe = probe as StandardProbe;
  const [tab, setTab] = useState<ProbeTab>("general");
  const [enabled, setEnabled] = useState(standardProbe.enabled);

  const changeEnabled = (value: boolean) => {
    standardProbe.setEnabled(value, runtime.cmdTranslator);
    setEnabled(value);
  };

  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const unsubscribe = runtime.cmdTranslator.onCommand.subscribe((cr) => {
      if (cr?.type === CommandType.UART_STATUS) {
        tick(1);
      }
    });
    return unsubscribe;
  }, [runtime]);

  return (
    <div className="probe-screen">
      <div className="content-tabs probe-tabs">
        <div className="tabs-group">
          <div className={tab === "general" ? "tab-item active" : "tab-item"}>
            <button className="tab-main" onClick={() => setTab("general")}>
              General
            </button>
          </div>
          <div className={tab === "decoders" ? "tab-item active" : "tab-item"}>
            <button className="tab-main" onClick={() => setTab("decoders")}>
              Decoders
            </button>
          </div>
        </div>
      </div>

      {tab === "general" && (
        <GeneralTab
          probe={standardProbe}
          enabled={enabled}
          onEnabledChange={changeEnabled}
        />
      )}
      {tab === "decoders" && (
        <DecodersTab
          probe={standardProbe}
          runtime={runtime}
          probeEnabled={enabled}
        />
      )}
    </div>
  );
}

type GeneralTabProps = {
  probe: StandardProbe;
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
};

function GeneralTab({ probe, enabled, onEnabledChange }: GeneralTabProps) {
  return (
    <div className="probe-sections">
      <Card
        title={`${probe.friendlyName} — Slot ${probe.slot + 1}`}
        headerRight={
          <Toggle
            className="card-header-toggle"
            checked={enabled}
            onChange={onEnabledChange}
            label={enabled ? "Enabled" : "Disabled"}
          />
        }
      >
        <p className="probe-description">
          The Standard Probe exposes four hardware decoders, two UART lines and
          two I²C lines, for capturing serial bus traffic. Configure each
          decoder under the Decoders tab. Enable the probe to start streaming
          its decoded events into the capture session.
        </p>

        <p className="probe-hint">
          The probe switch takes effect immediately. Decoder settings are staged
          and only reach the probe once applied.
        </p>

        <p className="probe-hint">Probe ID: {probe.id}</p>
      </Card>
    </div>
  );
}

type DecodersTabProps = {
  probe: StandardProbe;
  runtime: AnalyzerRuntime;
  probeEnabled: boolean;
};

function DecodersTab({ probe, runtime, probeEnabled }: DecodersTabProps) {
  const uart1rx = useDraft(probe.Uart1rx);
  const uart1tx = useDraft(probe.Uart1tx);
  const uart2rx = useDraft(probe.Uart2rx);
  const uart2tx = useDraft(probe.Uart2tx);
  const i2c1 = useDraft(probe.I2c1);
  const i2c2 = useDraft(probe.I2c2);

  const drafts = [uart1rx, uart1tx, uart2rx, uart2tx, i2c1, i2c2];
  const dirty = drafts.some((draft) => draft.dirty);

  const discard = () => drafts.forEach((draft) => draft.reset());

  const apply = () => {
    drafts.forEach((draft) => draft.commit());
    probe.apply(runtime.cmdTranslator);
  };

  return (
    <div className="probe-sections">
      <datalist id="baud-options">
        {BAUD_OPTIONS.map((value) => (
          <option value={value} />
        ))}
      </datalist>

      {!probeEnabled && (
        <div className="probe-notice">
          The probe is disabled, decoder settings are read-only until it is
          enabled again on the General tab.
        </div>
      )}

      <UartDecoderSection
        title="UART 1"
        rx={uart1rx}
        tx={uart1tx}
        probeEnabled={probeEnabled}
        estimatedBaud={probe.estimatedBaud.get(probe.Uart1rx.index)}
      />
      <UartDecoderSection
        title="UART 2"
        rx={uart2rx}
        tx={uart2tx}
        probeEnabled={probeEnabled}
        estimatedBaud={probe.estimatedBaud.get(probe.Uart2rx.index)}
      />
      <I2cDecoderSection
        title="I²C 1"
        channel={i2c1}
        probeEnabled={probeEnabled}
      />
      <I2cDecoderSection
        title="I²C 2"
        channel={i2c2}
        probeEnabled={probeEnabled}
      />

      <div className={dirty ? "probe-apply-bar dirty" : "probe-apply-bar"}>
        <span className="probe-apply-status">
          <span className="probe-apply-dot" />
          {dirty
            ? "Pending changes — not yet sent to the probe"
            : "Decoder settings are in sync with the probe"}
        </span>
        <div className="probe-apply-actions">
          <button disabled={!dirty || !probeEnabled} onClick={discard}>
            Discard
          </button>
          <button
            className="probe-apply-button"
            disabled={!dirty || !probeEnabled}
            onClick={apply}
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}

type DecoderCardProps = {
  title: string;
  enabled: boolean;
  probeEnabled: boolean;
  onEnabledChange: (value: boolean) => void;
  children: ComponentChildren;
};

function DecoderCard({
  title,
  enabled,
  probeEnabled,
  onEnabledChange,
  children,
}: DecoderCardProps) {
  return (
    <Card
      title={title}
      className="probe-decoder-card"
      bodyClassName={
        enabled && probeEnabled
          ? "probe-decoder-body"
          : "probe-decoder-body probe-fields-inert"
      }
      headerRight={
        <Toggle
          className="card-header-toggle"
          checked={enabled}
          disabled={!probeEnabled}
          onChange={onEnabledChange}
          label={enabled ? "Enabled" : "Disabled"}
        />
      }
    >
      {children}
    </Card>
  );
}

type UartDecoderSectionProps = {
  title: string;
  rx: Draft<UartChannel>;
  tx: Draft<UartChannel>;
  probeEnabled: boolean;
  estimatedBaud?: number;
};

function UartDecoderSection({
  title,
  rx,
  tx,
  probeEnabled,
  estimatedBaud,
}: UartDecoderSectionProps) {
  const enabled = rx.value.enabled || tx.value.enabled;
  const fieldsDisabled = !probeEnabled || !enabled;

  function setShared<K extends keyof UartChannel>(
    key: K,
    value: UartChannel[K],
  ) {
    rx.set(key, value);
    tx.set(key, value);
  }

  return (
    <DecoderCard
      title={title}
      enabled={enabled}
      probeEnabled={probeEnabled}
      onEnabledChange={(value) => setShared("enabled", value)}
    >
      <div className="settings-grid">
        <label className="field-label">
          Baud rate
          <input
            className="text-input"
            list="baud-options"
            value={baudLabel(rx.value.baud)}
            disabled={fieldsDisabled}
            onChange={(e) =>
              setShared("baud", parseBaud(e.currentTarget.value))
            }
          />
        </label>

        <label className="field-label">
          Parity
          <select
            className="select-input"
            value={String(rx.value.parity)}
            disabled={fieldsDisabled}
            onChange={(e) =>
              setShared("parity", Number(e.currentTarget.value) as UartParity)
            }
          >
            {PARITY_OPTIONS.map((option) => (
              <option value={String(option.value)}>{option.label}</option>
            ))}
          </select>
        </label>

        <label className="field-label">
          Data bits
          <select
            className="select-input"
            value={String(rx.value.dataBitCount)}
            disabled={fieldsDisabled}
            onChange={(e) =>
              setShared(
                "dataBitCount",
                Number(e.currentTarget.value) as UartChannel["dataBitCount"],
              )
            }
          >
            {DATA_BIT_OPTIONS.map((option) => (
              <option value={String(option)}>{option}</option>
            ))}
          </select>
        </label>

        <label className="field-label">
          Stop bits
          <input
            className="text-input"
            type="number"
            min="1"
            max="2"
            value={rx.value.stopBitCount}
            disabled={fieldsDisabled}
            onInput={(e) =>
              setShared(
                "stopBitCount",
                Number(e.currentTarget.value) >= 2 ? 2 : 1,
              )
            }
          />
        </label>

        <div className="field-label">
          Estimated baud
          <div className="probe-readout">
            <span className="probe-readout-value">
              {estimatedBaud && !fieldsDisabled ? estimatedBaud : "—"}
            </span>
          </div>
        </div>

        <div className="field-label">
          RX channel
          <div className="probe-channel-row">
            <span className="probe-readout probe-channel-label">
              ch {rx.value.enabled ? rx.value.index : "—"}
            </span>
            <Toggle
              checked={rx.value.enabled}
              disabled={fieldsDisabled}
              onChange={(value) => rx.set("enabled", value)}
              label="Enabled"
            />
          </div>
        </div>

        <div className="field-label">
          TX channel
          <div className="probe-channel-row">
            <span className="probe-readout probe-channel-label">
              ch {tx.value.enabled ? tx.value.index : "—"}
            </span>
            <Toggle
              checked={tx.value.enabled}
              disabled={fieldsDisabled}
              onChange={(value) => tx.set("enabled", value)}
              label="Enabled"
            />
          </div>
        </div>
      </div>
    </DecoderCard>
  );
}

type I2cDecoderSectionProps = {
  title: string;
  channel: Draft<I2CChannel>;
  probeEnabled: boolean;
};

function I2cDecoderSection({
  title,
  channel,
  probeEnabled,
}: I2cDecoderSectionProps) {
  return (
    <DecoderCard
      title={title}
      enabled={channel.value.enabled}
      probeEnabled={probeEnabled}
      onEnabledChange={(value) => channel.set("enabled", value)}
    >
      <div className="settings-grid">
        <div className="field-label">
          Channel
          <div className="probe-readout">
            <span className="probe-channel-label">ch {channel.value.index}</span>
          </div>
        </div>
      </div>
    </DecoderCard>
  );
}
