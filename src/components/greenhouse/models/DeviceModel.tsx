import { DehumidifierModel } from './DehumidifierModel';
import { FanModel } from './FanModel';
import { GrowLightModel } from './GrowLightModel';
import { HumidifierModel } from './HumidifierModel';
import { IrrigationValveModel } from './IrrigationValveModel';
import { CoolingAcModel } from './CoolingAcModel';
import { SoilHeaterModel } from './SoilHeaterModel';
import type { ControlDevice } from '../../../types';

export type DeviceVisualProps = {
  enabled: boolean;
  online: boolean;
  activityLevel: number;
  gear: number;
};

export function DeviceModel({
  device,
  activityLevel,
  gear
}: {
  device: ControlDevice;
  activityLevel: number;
  gear: number;
}) {
  const common = { enabled: device.enabled, online: device.online, activityLevel, gear };

  switch (device.type) {
    case 'dehumidifier':
      return <DehumidifierModel {...common} />;
    case 'humidifier':
      return <HumidifierModel {...common} />;
    case 'irrigationValve':
      return <IrrigationValveModel {...common} />;
    case 'growLight':
      return <GrowLightModel {...common} />;
    case 'fan':
      return <FanModel {...common} />;
    case 'coolingAc':
      return <CoolingAcModel {...common} />;
    case 'soilHeater':
      return <SoilHeaterModel {...common} />;
    default:
      return null;
  }
}
