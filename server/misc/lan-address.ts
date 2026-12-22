import type { NetworkInterfaceInfo } from "node:os";

type NetworkInterfaces = NodeJS.Dict<NetworkInterfaceInfo[]>;

// VPNs, virtual machines and containers all have addresses of their own, but nobody's phone can reach them
const VIRTUAL_INTERFACE_NAME = /^(utun|tun|tap|ppp|wg|tailscale|zt|docker|br-|bridge|veth|virbr|vmnet|vboxnet|vnic|llw|awdl)|virtual|vethernet|vmware|vpn|wsl/i;

// home networks almost always use one of these, roughly in this order
const PRIVATE_ADDRESSES = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./];

// which address should everyone else on the wifi use to reach this computer? a computer can have plenty of them, so go with the best guess
export function getLANAddress(interfaces: NetworkInterfaces) {
    const getPenalty = (name: string, address: string) => {
        const privateIndex = PRIVATE_ADDRESSES.findIndex(pattern => pattern.test(address));
        return (VIRTUAL_INTERFACE_NAME.test(name) ? 10 : 0) + (privateIndex >= 0 ? privateIndex : PRIVATE_ADDRESSES.length);
    };

    return Object.entries(interfaces)
        .flatMap(([name, infos = []]) => infos.map(info => ({ ...info, penalty: getPenalty(name, info.address) })))
        .filter(info => info.family === "IPv4" && !info.internal && !info.address.startsWith("169.254."))
        .sort((a, b) => a.penalty - b.penalty)[0]?.address;
}
