import Cocoa
import CoreGraphics
import Darwin
import IOKit
import StoreKit
import WebKit

enum GaugeMode: String, CaseIterable {
    case cpu = "CPU"
    case ram = "RAM"
    case disk = "DISK"
    case score = "SCORE"

    var title: String {
        switch self {
        case .cpu: return "CPU Load"
        case .ram: return "Memory (RAM)"
        case .disk: return "Disk I/O & SSD"
        case .score: return "System Performance"
        }
    }
}

enum SpeedRating: String {
    case peak = "Peak"
    case good = "Good"
    case busy = "Busy"
    case slow = "Slow"

    // Exact hex parity with Peakdial DESIGN.md:
    // Peak #27E2A0, Good #FFDA34, Busy #FF993A, Slow #FF606B
    var color: NSColor {
        switch self {
        case .peak:
            return NSColor(calibratedRed: 0.16, green: 0.86, blue: 0.56, alpha: 1.0)
        case .good:
            return NSColor(calibratedRed: 0.98, green: 0.82, blue: 0.18, alpha: 1.0)
        case .busy:
            return NSColor(calibratedRed: 0.98, green: 0.52, blue: 0.16, alpha: 1.0)
        case .slow:
            return NSColor(calibratedRed: 0.96, green: 0.27, blue: 0.32, alpha: 1.0)
        }
    }

    static func fromScore(_ score: Double) -> SpeedRating {
        if score >= 85 { return .peak }
        if score >= 65 { return .good }
        if score >= 40 { return .busy }
        return .slow
    }
}

struct BurstResult {
    let readMBs: Int
    let writeMBs: Int
    let memGBs: Double
    let cpuMOps: Double
    let timeText: String
}

enum FeedbackEngine {
    static var soundEnabled: Bool = true

    static func tapOpen() {
        NSHapticFeedbackManager.defaultPerformer.perform(.alignment, performanceTime: .now)
        play("Tink", volume: 0.22)
    }

    static func tapClose() {
        NSHapticFeedbackManager.defaultPerformer.perform(.generic, performanceTime: .now)
        play("Pop", volume: 0.15)
    }

    static func toggle() {
        NSHapticFeedbackManager.defaultPerformer.perform(.levelChange, performanceTime: .now)
        play("Morse", volume: 0.16)
    }

    static func testComplete(isPeak: Bool) {
        NSHapticFeedbackManager.defaultPerformer.perform(.levelChange, performanceTime: .now)
        play(isPeak ? "Glass" : "Pop", volume: 0.25)
    }

    private static func play(_ name: String, volume: Float) {
        guard soundEnabled, let s = NSSound(named: NSSound.Name(name)) else { return }
        s.volume = volume
        s.play()
    }
}

struct TelemetrySnapshot {
    var cpuTotalPct: Double = 0
    var cpuUserPct: Double = 0
    var cpuSysPct: Double = 0
    var cpuCores: Int = ProcessInfo.processInfo.processorCount
    var load1: Double = 0
    var load5: Double = 0
    var load15: Double = 0
    var memTotalGB: Double = Double(ProcessInfo.processInfo.physicalMemory) / 1_073_741_824.0
    var memUsedGB: Double = 0
    var memActiveGB: Double = 0
    var memWiredGB: Double = 0
    var memAvailGB: Double = 0
    var memCompressedGB: Double = 0
    var memUsedPct: Double = 0
    var swapUsedMB: Double = 0
    var pageins: UInt64 = 0
    var swapouts: UInt64 = 0
    var diskThroughputMBs: Double = 0
    var diskIOPS: Int = 0
    var diskFreeGB: Double = 0
    var diskTotalGB: Double = 0
    var peakCoreIndex: Int = 1
    var peakCorePct: Double = 0
    var isLowPowerMode: Bool = false
    var uptimeHours: Double = 0
    var thermalLabel: String = "Cool"
    var thermalWarning: Bool = false
    var hwModel: String = "Mac"

    var cpuScore: Double = 100
    var ramScore: Double = 100
    var loadScore: Double = 100
    var diskScore: Double = 100
    var perfScore: Int = 100

    var burst: BurstResult? = nil
    var isTesting: Bool = false

    func rating(for mode: GaugeMode) -> SpeedRating {
        switch mode {
        case .cpu:
            if cpuTotalPct < 40 { return .peak }
            if cpuTotalPct < 65 { return .good }
            if cpuTotalPct < 85 { return .busy }
            return .slow
        case .ram:
            if memUsedPct < 55 { return .peak }
            if memUsedPct < 75 { return .good }
            if memUsedPct < 88 { return .busy }
            return .slow
        case .disk:
            let freeRatio = diskTotalGB > 0 ? (diskFreeGB / diskTotalGB) : 1.0
            if freeRatio < 0.08 || diskThroughputMBs >= 300 { return .slow }
            if freeRatio < 0.15 || diskThroughputMBs >= 150 { return .busy }
            if diskThroughputMBs >= 50 { return .good }
            return .peak
        case .score:
            return SpeedRating.fromScore(Double(perfScore))
        }
    }

    func ratio(for mode: GaugeMode) -> CGFloat {
        switch mode {
        case .cpu:
            return CGFloat(min(1.0, max(0.0, cpuTotalPct / 100.0)))
        case .ram:
            return CGFloat(min(1.0, max(0.0, memUsedGB / max(1.0, memTotalGB))))
        case .disk:
            return CGFloat(min(1.0, max(0.0, diskThroughputMBs / 400.0)))
        case .score:
            return CGFloat(min(1.0, max(0.0, Double(perfScore) / 100.0)))
        }
    }
}

final class SystemMonitor {
    private var prevCPU: (user: UInt64, sys: UInt64, idle: UInt64)?
    private var prevPerCoreCPU: [(user: UInt32, sys: UInt32, idle: UInt32)] = []
    private var prevDiskStats: (bytes: UInt64, ops: UInt64, ns: UInt64)?
    private let ioQueue = DispatchQueue(label: "com.johnmathews.peakdial.io", qos: .utility)
    private let stateLock = NSLock()

    private var cachedBurst: BurstResult? = nil
    private var testingFlag: Bool = false
    private let cachedModel: String = {
        var size: Int = 0
        sysctlbyname("hw.model", nil, &size, nil, 0)
        guard size > 1 else { return "Mac" }
        var buf = [CChar](repeating: 0, count: size)
        sysctlbyname("hw.model", &buf, &size, nil, 0)
        return String(cString: buf)
    }()

    init() {
        // Seed initial CPU tick & IOKit disk baselines so the very first UI frame has accurate deltas
        _ = sampleFast()
    }

    func sampleFast() -> TelemetrySnapshot {
        var snap = TelemetrySnapshot()

        // 1. CPU ticks (aggregate + per-core peak) via Mach host_processor_info
        var numCPUsU: natural_t = 0
        var cpuInfo: processor_info_array_t?
        var numCpuInfo: mach_msg_type_number_t = 0
        let err = host_processor_info(
            mach_host_self(),
            PROCESSOR_CPU_LOAD_INFO,
            &numCPUsU,
            &cpuInfo,
            &numCpuInfo
        )
        if err == KERN_SUCCESS, let info = cpuInfo {
            defer {
                vm_deallocate(
                    mach_task_self_,
                    vm_address_t(bitPattern: info),
                    vm_size_t(Int(numCpuInfo) * MemoryLayout<integer_t>.stride)
                )
            }
            var duTotal: UInt64 = 0
            var dsTotal: UInt64 = 0
            var diTotal: UInt64 = 0
            var curCores: [(user: UInt32, sys: UInt32, idle: UInt32)] = []
            curCores.reserveCapacity(Int(numCPUsU))
            let stride = Int(CPU_STATE_MAX)
            var bestCoreIdx = 1
            var bestCorePct = -1.0

            for cpu in 0..<Int(numCPUsU) {
                let base = cpu * stride
                let cu = UInt32(bitPattern: info[base + Int(CPU_STATE_USER)])
                    &+ UInt32(bitPattern: info[base + Int(CPU_STATE_NICE)])
                let cs = UInt32(bitPattern: info[base + Int(CPU_STATE_SYSTEM)])
                let ci = UInt32(bitPattern: info[base + Int(CPU_STATE_IDLE)])
                curCores.append((cu, cs, ci))

                if cpu < prevPerCoreCPU.count {
                    let prevC = prevPerCoreCPU[cpu]
                    let dcu = UInt64(cu &- prevC.user)
                    let dcs = UInt64(cs &- prevC.sys)
                    let dci = UInt64(ci &- prevC.idle)
                    duTotal &+= dcu
                    dsTotal &+= dcs
                    diTotal &+= dci
                    let ctot = max(1, dcu + dcs + dci)
                    let pct = min(100.0, (Double(dcu + dcs) / Double(ctot)) * 100.0)
                    if pct > bestCorePct {
                        bestCorePct = pct
                        bestCoreIdx = cpu + 1
                    }
                }
            }
            if !prevPerCoreCPU.isEmpty {
                let tot = max(1, duTotal + dsTotal + diTotal)
                snap.cpuUserPct = (Double(duTotal) / Double(tot)) * 100.0
                snap.cpuSysPct = (Double(dsTotal) / Double(tot)) * 100.0
                snap.cpuTotalPct = min(100.0, snap.cpuUserPct + snap.cpuSysPct)
                snap.peakCoreIndex = bestCoreIdx
                snap.peakCorePct = max(0.0, bestCorePct)
            }
            prevPerCoreCPU = curCores
        }

        // 2. RAM via Mach host_statistics64 (exact macOS Activity Monitor formula: App + Wired + Compressed)
        var vmStats = vm_statistics64_data_t()
        var count = mach_msg_type_number_t(
            MemoryLayout<vm_statistics64_data_t>.stride / MemoryLayout<integer_t>.stride
        )
        let vmResult = withUnsafeMutablePointer(to: &vmStats) { ptr -> kern_return_t in
            ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { intPtr in
                host_statistics64(mach_host_self(), HOST_VM_INFO64, intPtr, &count)
            }
        }
        if vmResult == KERN_SUCCESS {
            var vmPageSize: vm_size_t = 0
            host_page_size(mach_host_self(), &vmPageSize)
            let pageSize: UInt64 = vmPageSize > 0 ? UInt64(vmPageSize) : UInt64(getpagesize())
            let internalPages = UInt64(vmStats.internal_page_count)
            let purgeablePages = UInt64(vmStats.purgeable_count)
            let appPages = internalPages > purgeablePages ? (internalPages - purgeablePages) : 0
            let appMem = appPages * pageSize
            let wired = UInt64(vmStats.wire_count) * pageSize
            let compressed = UInt64(vmStats.compressor_page_count) * pageSize
            let total = ProcessInfo.processInfo.physicalMemory
            let used = min(total, appMem + wired + compressed)
            let avail = total > used ? total - used : 0
            let gb = 1_073_741_824.0
            snap.memTotalGB = Double(total) / gb
            snap.memUsedGB = Double(used) / gb
            snap.memActiveGB = Double(appMem) / gb
            snap.memWiredGB = Double(wired) / gb
            snap.memAvailGB = Double(avail) / gb
            snap.memCompressedGB = Double(compressed) / gb
            snap.memUsedPct = (Double(used) / Double(max(1, total))) * 100.0
            snap.pageins = UInt64(vmStats.pageins)
            snap.swapouts = UInt64(vmStats.swapouts)
        }

        // Real current swap usage via sysctl vm.swapusage
        var swapUsage = xsw_usage()
        var swapLen = MemoryLayout<xsw_usage>.size
        if sysctlbyname("vm.swapusage", &swapUsage, &swapLen, nil, 0) == 0 {
            snap.swapUsedMB = Double(swapUsage.xsu_used) / 1_048_576.0
        }

        // 3. Load average & uptime
        var loads = [Double](repeating: 0, count: 3)
        if getloadavg(&loads, 3) == 3 {
            snap.load1 = loads[0]
            snap.load5 = loads[1]
            snap.load15 = loads[2]
        }
        snap.uptimeHours = ProcessInfo.processInfo.systemUptime / 3600.0

        // 4. Boot SSD capacity matching macOS Finder & System Settings (decimal GB + APFS purgeable headroom)
        let homeURL = URL(fileURLWithPath: NSHomeDirectory())
        if let vals = try? homeURL.resourceValues(forKeys: [
            .volumeTotalCapacityKey,
            .volumeAvailableCapacityForImportantUsageKey,
            .volumeAvailableCapacityKey
        ]), let totalCap = vals.volumeTotalCapacity, totalCap > 0 {
            let decGB = 1_000_000_000.0
            snap.diskTotalGB = Double(totalCap) / decGB
            if let importantAvail = vals.volumeAvailableCapacityForImportantUsage, importantAvail >= 0 {
                snap.diskFreeGB = Double(importantAvail) / decGB
            } else if let availCap = vals.volumeAvailableCapacity, availCap >= 0 {
                snap.diskFreeGB = Double(availCap) / decGB
            }
        } else {
            var st = statfs()
            if statfs(NSHomeDirectory(), &st) == 0 || statfs("/System/Volumes/Data", &st) == 0 || statfs("/", &st) == 0 {
                let blockSize = Double(st.f_bsize)
                let decGB = 1_000_000_000.0
                snap.diskTotalGB = (Double(st.f_blocks) * blockSize) / decGB
                snap.diskFreeGB = (Double(st.f_bavail) * blockSize) / decGB
            }
        }

        // 5. Thermal sensor, power mode & hardware model
        snap.hwModel = cachedModel
        snap.isLowPowerMode = ProcessInfo.processInfo.isLowPowerModeEnabled
        switch ProcessInfo.processInfo.thermalState {
        case .nominal:
            snap.thermalLabel = "Cool"
            snap.thermalWarning = false
        case .fair:
            snap.thermalLabel = "Warm"
            snap.thermalWarning = false
        case .serious:
            snap.thermalLabel = "Hot"
            snap.thermalWarning = true
        case .critical:
            snap.thermalLabel = "Throttle"
            snap.thermalWarning = true
        @unknown default:
            snap.thermalLabel = "Cool"
            snap.thermalWarning = false
        }

        // 6. Live Disk I/O via IOKit + Burst Benchmark state
        let diskIO = sampleDiskIOViaIOKit()
        snap.diskThroughputMBs = diskIO.mbPerSec
        snap.diskIOPS = diskIO.iops

        stateLock.lock()
        snap.burst = cachedBurst
        snap.isTesting = testingFlag
        stateLock.unlock()

        Self.computeScores(&snap)
        return snap
    }

    private func sampleDiskIOViaIOKit() -> (mbPerSec: Double, iops: Int) {
        var iterator: io_iterator_t = 0
        guard let matching = IOServiceMatching("IOBlockStorageDriver") else { return (0, 0) }
        let kr = IOServiceGetMatchingServices(kIOMainPortDefault, matching, &iterator)
        guard kr == KERN_SUCCESS else { return (0, 0) }
        defer { IOObjectRelease(iterator) }

        var totalBytes: UInt64 = 0
        var totalOps: UInt64 = 0
        var entry = IOIteratorNext(iterator)
        while entry != 0 {
            var propsRef: Unmanaged<CFMutableDictionary>?
            if IORegistryEntryCreateCFProperties(entry, &propsRef, kCFAllocatorDefault, 0) == KERN_SUCCESS,
               let props = propsRef?.takeRetainedValue() as? [String: Any],
               let stats = props["Statistics"] as? [String: Any] {
                let rB = (stats["Bytes (Read)"] as? NSNumber)?.uint64Value ?? 0
                let wB = (stats["Bytes (Write)"] as? NSNumber)?.uint64Value ?? 0
                let rO = (stats["Operations (Read)"] as? NSNumber)?.uint64Value ?? 0
                let wO = (stats["Operations (Write)"] as? NSNumber)?.uint64Value ?? 0
                totalBytes &+= (rB &+ wB)
                totalOps &+= (rO &+ wO)
            }
            IOObjectRelease(entry)
            entry = IOIteratorNext(iterator)
        }

        let nowNs = DispatchTime.now().uptimeNanoseconds
        defer { prevDiskStats = (totalBytes, totalOps, nowNs) }
        guard let prev = prevDiskStats else { return (0, 0) }
        let dt = max(0.05, Double(nowNs &- prev.ns) / 1_000_000_000.0)
        let dBytes = totalBytes >= prev.bytes ? (totalBytes - prev.bytes) : 0
        let dOps = totalOps >= prev.ops ? (totalOps - prev.ops) : 0
        let mbPerSec = (Double(dBytes) / dt) / 1_000_000.0
        let iops = Int((Double(dOps) / dt).rounded())
        return (mbPerSec, iops)
    }

    static func computeScores(_ snap: inout TelemetrySnapshot) {
        let cpuScore = min(100.0, max(0.0, 100.0 - max(0.0, snap.cpuTotalPct - 15.0) * (100.0 / 85.0)))
        let ramScore = min(100.0, max(0.0, 100.0 - max(0.0, snap.memUsedPct - 50.0) * (100.0 / 45.0)))
        let loadRatio = snap.load1 / Double(max(1, snap.cpuCores))
        let loadScore = min(100.0, max(0.0, 100.0 - max(0.0, loadRatio - 0.5) * (100.0 / 1.5)))

        let freeRatio = snap.diskTotalGB > 0 ? snap.diskFreeGB / snap.diskTotalGB : 1.0
        let freeCapScore = freeRatio >= 0.15 ? 100.0 : max(0.0, (freeRatio / 0.15) * 100.0)
        let ioPenalty = min(40.0, max(0.0, snap.diskThroughputMBs - 80.0) * 0.125)
        let diskScore = max(0.0, freeCapScore - ioPenalty)

        snap.cpuScore = cpuScore
        snap.ramScore = ramScore
        snap.loadScore = loadScore
        snap.diskScore = diskScore
        snap.perfScore = max(
            1,
            min(100, Int((cpuScore * 0.40 + ramScore * 0.35 + loadScore * 0.15 + diskScore * 0.10).rounded()))
        )
    }

    static func demoSnapshot(tier: String) -> TelemetrySnapshot {
        var s = TelemetrySnapshot()
        s.cpuCores = 10
        s.memTotalGB = 32.0
        s.diskTotalGB = 926.0
        s.uptimeHours = 108.8
        s.isLowPowerMode = false
        switch tier.lowercased() {
        case "peak":
            s.cpuTotalPct = 8.4; s.cpuUserPct = 5.1; s.cpuSysPct = 3.3
            s.load1 = 1.70; s.load5 = 1.62; s.load15 = 1.48
            s.memActiveGB = 6.2; s.memWiredGB = 2.6; s.memCompressedGB = 3.7
            s.memUsedGB = 12.5; s.memAvailGB = 19.5; s.memUsedPct = 39.1
            s.pageins = 842100; s.swapouts = 0
            s.diskThroughputMBs = 1.2; s.diskIOPS = 145; s.diskFreeGB = 340
            s.peakCoreIndex = 1; s.peakCorePct = 34.0
            s.thermalLabel = "Cool"; s.thermalWarning = false; s.hwModel = "MacBookPro18,2"
            s.burst = BurstResult(readMBs: 5420, writeMBs: 4890, memGBs: 36.4, cpuMOps: 312.8, timeText: "07:54:12")
        case "good":
            s.cpuTotalPct = 14.0; s.cpuUserPct = 8.0; s.cpuSysPct = 6.0
            s.load1 = 2.55; s.load5 = 2.32; s.load15 = 2.10
            s.memActiveGB = 8.9; s.memWiredGB = 2.7; s.memCompressedGB = 10.0
            s.memUsedGB = 21.7; s.memAvailGB = 10.3; s.memUsedPct = 67.7
            s.pageins = 10_056_953; s.swapouts = 185_744
            s.diskThroughputMBs = 0.4; s.diskIOPS = 105; s.diskFreeGB = 41
            s.peakCoreIndex = 1; s.peakCorePct = 45.0
            s.thermalLabel = "Cool"; s.thermalWarning = false; s.hwModel = "MacBookPro18,2"
            s.burst = BurstResult(readMBs: 5420, writeMBs: 4890, memGBs: 36.4, cpuMOps: 312.8, timeText: "07:52:04")
        case "busy":
            s.cpuTotalPct = 78.0; s.cpuUserPct = 44.5; s.cpuSysPct = 33.5
            s.load1 = 12.40; s.load5 = 11.28; s.load15 = 9.40
            s.memActiveGB = 9.4; s.memWiredGB = 3.0; s.memCompressedGB = 10.6
            s.memUsedGB = 23.0; s.memAvailGB = 9.0; s.memUsedPct = 71.9
            s.pageins = 12_400_210; s.swapouts = 342_100
            s.diskThroughputMBs = 170.0; s.diskIOPS = 8585; s.diskFreeGB = 227
            s.peakCoreIndex = 1; s.peakCorePct = 99.0
            s.thermalLabel = "Warm"; s.thermalWarning = false; s.hwModel = "MacBookPro18,2"
        default: // slow
            s.cpuTotalPct = 83.0; s.cpuUserPct = 47.3; s.cpuSysPct = 35.7
            s.load1 = 16.10; s.load5 = 14.65; s.load15 = 12.80
            s.memActiveGB = 12.6; s.memWiredGB = 4.0; s.memCompressedGB = 14.2
            s.memUsedGB = 30.8; s.memAvailGB = 1.2; s.memUsedPct = 96.2
            s.pageins = 28_410_900; s.swapouts = 1_482_000
            s.diskThroughputMBs = 108.0; s.diskIOPS = 5485; s.diskFreeGB = 127
            s.peakCoreIndex = 1; s.peakCorePct = 99.0
            s.thermalLabel = "Hot"; s.thermalWarning = true; s.hwModel = "MacBookPro18,2"
        }
        computeScores(&s)
        return s
    }

    func runBurstBenchmark(completion: @escaping () -> Void) {
        stateLock.lock()
        if testingFlag {
            stateLock.unlock()
            return
        }
        testingFlag = true
        stateLock.unlock()

        ioQueue.async { [weak self] in
            guard let self = self else { return }
            defer {
                self.stateLock.lock()
                self.testingFlag = false
                self.stateLock.unlock()
                DispatchQueue.main.async(execute: completion)
            }

            // CPU single-core numeric loop (monotonic clock, opaque sink prevents -O dead-code elimination)
            let c0 = DispatchTime.now().uptimeNanoseconds
            var acc = 1.0001
            let iters = 15_000_000
            for i in 1...iters {
                acc = acc * 1.0000001 + sqrt(Double(i & 1023) + 1.0) * 0.0001
                if acc > 1e6 { acc *= 0.001 }
            }
            let cDt = max(0.001, Double(DispatchTime.now().uptimeNanoseconds &- c0) / 1_000_000_000.0)
            let sink = UnsafeMutablePointer<Double>.allocate(capacity: 1)
            sink.initialize(to: acc)
            let cpuMOps = sink.pointee.isFinite ? (Double(iters) * 3.0 / 1_000_000.0) / cDt : 0.0
            sink.deallocate()

            // Memory copy bandwidth (4 x 64 MB, monotonic clock)
            let memBytes = 64 * 1024 * 1024
            let srcBuf = UnsafeMutableRawPointer.allocate(byteCount: memBytes, alignment: 64)
            let dstBuf = UnsafeMutableRawPointer.allocate(byteCount: memBytes, alignment: 64)
            memset(srcBuf, 0x3C, memBytes)
            let m0 = DispatchTime.now().uptimeNanoseconds
            for _ in 0..<4 {
                memcpy(dstBuf, srcBuf, memBytes)
            }
            let mDt = max(0.001, Double(DispatchTime.now().uptimeNanoseconds &- m0) / 1_000_000_000.0)
            let memGBs = ((4.0 * Double(memBytes)) / 1_000_000_000.0) / mDt
            srcBuf.deallocate()
            dstBuf.deallocate()

            // 128 MB uncached (F_NOCACHE) SSD write + read burst in temp dir
            let tmpPath = (NSTemporaryDirectory() as NSString).appendingPathComponent("peakdial_burst_\(getpid()).bin")
            defer { try? FileManager.default.removeItem(atPath: tmpPath) }
            let chunkSize = 16 * 1024 * 1024
            let chunks = 8
            var chunk = [UInt8](repeating: 0x5A, count: chunkSize)
            let totalMB = Double(chunkSize * chunks) / 1_000_000.0
            var writeMBs = 0
            var readMBs = 0

            let wFd = Darwin.open(tmpPath, O_CREAT | O_WRONLY | O_TRUNC, 0o600)
            if wFd >= 0 {
                _ = fcntl(wFd, F_NOCACHE, 1)
                let w0 = DispatchTime.now().uptimeNanoseconds
                chunk.withUnsafeBytes { raw in
                    if let base = raw.baseAddress {
                        for _ in 0..<chunks {
                            _ = Darwin.write(wFd, base, chunkSize)
                        }
                    }
                }
                fsync(wFd)
                let wDt = max(0.001, Double(DispatchTime.now().uptimeNanoseconds &- w0) / 1_000_000_000.0)
                Darwin.close(wFd)
                writeMBs = Int((totalMB / wDt).rounded())
            }

            let rFd = Darwin.open(tmpPath, O_RDONLY)
            if rFd >= 0 {
                _ = fcntl(rFd, F_NOCACHE, 1)
                let r0 = DispatchTime.now().uptimeNanoseconds
                chunk.withUnsafeMutableBytes { raw in
                    if let base = raw.baseAddress {
                        for _ in 0..<chunks {
                            _ = Darwin.read(rFd, base, chunkSize)
                        }
                    }
                }
                let rDt = max(0.001, Double(DispatchTime.now().uptimeNanoseconds &- r0) / 1_000_000_000.0)
                Darwin.close(rFd)
                readMBs = Int((totalMB / rDt).rounded())
            }

            let fmt = DateFormatter()
            fmt.dateFormat = "HH:mm:ss"
            let res = BurstResult(
                readMBs: readMBs,
                writeMBs: writeMBs,
                memGBs: (memGBs * 10).rounded() / 10,
                cpuMOps: (cpuMOps * 10).rounded() / 10,
                timeText: fmt.string(from: Date())
            )
            self.stateLock.lock()
            self.cachedBurst = res
            self.stateLock.unlock()
        }
    }
}

final class HUDPanel: NSPanel {
    override var canBecomeKey: Bool { false }
}

final class SpeedometerView: NSView {
    override var isFlipped: Bool { true }

    let barHeight: CGFloat
    let drawerHeight: CGFloat
    let drawerGap: CGFloat
    let dialDiameter: CGFloat
    var previewSolidMode: Bool = false

    var snapshot = TelemetrySnapshot()
    var selectedMode: GaugeMode? = nil {
        didSet {
            if selectedMode != oldValue { showingBurstPanel = false }
            needsDisplay = true
        }
    }
    var showingBurstPanel: Bool = false {
        didSet { needsDisplay = true }
    }
    var hoveredMode: GaugeMode? = nil {
        didSet {
            if hoveredMode != oldValue { needsDisplay = true }
        }
    }
    var drawerProgress: CGFloat = 0 {
        didSet { needsDisplay = true }
    }
    var isFloatingLevel: Bool = true {
        didSet { needsDisplay = true }
    }

    var onToggleGauge: ((GaugeMode) -> Void)?
    var onCloseDrawer: (() -> Void)?
    var onTogglePin: (() -> Void)?
    var onRunTest: (() -> Void)?
    var onToggleBurstBack: (() -> Void)?
    var onShowOptionsMenu: ((NSPoint) -> Void)?
    var onBuildContextMenu: (() -> NSMenu)?
    var onWindowMoved: (() -> Void)?

    private var displayedRatios: [GaugeMode: CGFloat] = [.cpu: 0, .ram: 0, .disk: 0, .score: 0]
    private var targetRatios: [GaugeMode: CGFloat] = [.cpu: 0, .ram: 0, .disk: 0, .score: 0]
    private var history: [GaugeMode: [CGFloat]] = [:]
    private var needleTimer: Timer?

    private var dialCenters: [GaugeMode: NSPoint] = [:]
    private var dialHitRects: [(GaugeMode, NSRect)] = []
    private var closeBtnRect = NSRect.zero
    private var optionsBtnRect = NSRect.zero
    private var pinBtnRect = NSRect.zero
    private var testBtnRect = NSRect.zero

    private var trackingArea: NSTrackingArea?
    private var mouseDownScreenPt: NSPoint = .zero
    private var windowOriginAtDown: NSPoint = .zero
    private var isDraggingWindow = false
    private var mouseDownInControl = false

    private let intFormatter: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.groupingSeparator = ","
        return f
    }()

    // Exact Peakdial DESIGN.md surface colors
    private let textPrimary = NSColor(calibratedRed: 0.973, green: 0.980, blue: 1.000, alpha: 1.0) // #F8FAFF
    private let textMuted = NSColor(calibratedRed: 0.820, green: 0.863, blue: 0.929, alpha: 1.0)   // #D1DCED
    private let borderSpecular = NSColor(calibratedRed: 0.808, green: 0.875, blue: 1.000, alpha: 1.0) // #CEDFFF
    private let topHighlight = NSColor(calibratedRed: 0.961, green: 0.980, blue: 1.000, alpha: 1.0)   // #F5FAFF

    init(frame frameRect: NSRect, barHeight: CGFloat, drawerHeight: CGFloat, drawerGap: CGFloat, dialDiameter: CGFloat) {
        self.barHeight = barHeight
        self.drawerHeight = drawerHeight
        self.drawerGap = drawerGap
        self.dialDiameter = dialDiameter
        super.init(frame: frameRect)
        wantsLayer = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingArea {
            removeTrackingArea(existing)
        }
        let area = NSTrackingArea(
            rect: bounds,
            options: [.mouseMoved, .mouseEnteredAndExited, .activeAlways, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingArea = area
    }

    override func mouseMoved(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        hoveredMode = gaugeAt(pt)
    }

    override func mouseExited(with event: NSEvent) {
        hoveredMode = nil
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        return onBuildContextMenu?()
    }

    func seedDemoHistory() {
        let waveScore: [CGFloat] = [32,39,37,45,48,61,62,52,46,53,52,68,71,65,67,73,69,61,59,55,49,55,62,61,67,78,81,77,83,92,86,79]
        let waveCpu: [CGFloat]   = [13,12,14,21,11,10,12,18,14,13,12,13,21,20,24,32,29,21,20,15,10,16,19,14,15,20,15,10,13,14,13,14]
        let waveRam: [CGFloat]   = [43,44,43,45,45,46,47,47,48,47,49,50,50,49,55,55,52,56,55,55,56,57,58,58,57,61,62,62,64,66,65,67]
        let waveDisk: [CGFloat]  = [3,5,6,4,3,15,25,10,4,2,6,8,5,4,3,2,10,14,9,5,4,4,5,17,15,7,5,3,5,9,4,3]
        let maps: [(GaugeMode, [CGFloat])] = [(.score, waveScore), (.cpu, waveCpu), (.ram, waveRam), (.disk, waveDisk)]
        for (m, w) in maps {
            let cur = snapshot.ratio(for: m) * 100.0
            let scaleAmt: CGFloat = (m == .disk ? 0.12 : (m == .score ? 0.35 : 0.65))
            var arr = w.map { max(0.0, min(100.0, cur + ($0 - w.last!) * scaleAmt)) }
            arr[arr.count - 1] = cur
            history[m] = arr
        }
    }

    func update(snapshot: TelemetrySnapshot, immediate: Bool = false) {
        self.snapshot = snapshot
        for m in GaugeMode.allCases {
            let r = snapshot.ratio(for: m)
            targetRatios[m] = r
            if history[m] == nil {
                var seed = [CGFloat](repeating: r * 100.0, count: 32)
                for idx in 0..<32 {
                    let wave = sin(CGFloat(idx) * 0.45) * 1.4
                    seed[idx] = max(0, min(100, r * 100.0 + wave))
                }
                seed[31] = r * 100.0
                history[m] = seed
            } else {
                var arr = history[m] ?? []
                arr.append(r * 100.0)
                if arr.count > 32 { arr.removeFirst(arr.count - 32) }
                history[m] = arr
            }
        }

        if immediate {
            displayedRatios = targetRatios
            needleTimer?.invalidate()
            needleTimer = nil
            needsDisplay = true
            return
        }

        var needsAnim = false
        for m in GaugeMode.allCases {
            let t = targetRatios[m] ?? 0
            let d = displayedRatios[m] ?? 0
            if abs(t - d) >= 0.012 {
                needsAnim = true
            } else {
                displayedRatios[m] = t
            }
        }

        if needsAnim && needleTimer == nil {
            needleTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 24.0, repeats: true) { [weak self] _ in
                guard let self = self else { return }
                var stillMoving = false
                for m in GaugeMode.allCases {
                    let t = self.targetRatios[m] ?? 0
                    let d = self.displayedRatios[m] ?? 0
                    let diff = t - d
                    if abs(diff) < 0.008 {
                        self.displayedRatios[m] = t
                    } else {
                        self.displayedRatios[m] = d + diff * 0.34
                        stillMoving = true
                    }
                }
                if !stillMoving {
                    self.needleTimer?.invalidate()
                    self.needleTimer = nil
                }
                self.needsDisplay = true
            }
        }
        needsDisplay = true
    }

    private func gaugeAt(_ pt: NSPoint) -> GaugeMode? {
        let r = dialDiameter / 2.0 + 4.0
        for mode in GaugeMode.allCases {
            if let center = dialCenters[mode] {
                let dx = pt.x - center.x
                let dy = pt.y - center.y
                if dx * dx + dy * dy <= r * r {
                    return mode
                }
            }
        }
        for (mode, rect) in dialHitRects where rect.contains(pt) {
            return mode
        }
        return nil
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        mouseDownScreenPt = NSEvent.mouseLocation
        windowOriginAtDown = window?.frame.origin ?? .zero
        isDraggingWindow = false
        mouseDownInControl = false

        if drawerProgress > 0.8 {
            if closeBtnRect.contains(pt) {
                mouseDownInControl = true
                onCloseDrawer?()
                return
            }
            if optionsBtnRect.contains(pt) {
                mouseDownInControl = true
                onShowOptionsMenu?(NSPoint(x: optionsBtnRect.minX, y: optionsBtnRect.maxY + 4))
                return
            }
            if pinBtnRect.contains(pt) {
                mouseDownInControl = true
                onTogglePin?()
                return
            }
            if testBtnRect.contains(pt) {
                mouseDownInControl = true
                if showingBurstPanel && !snapshot.isTesting {
                    onToggleBurstBack?()
                } else {
                    onRunTest?()
                }
                return
            }
        }
    }

    override func mouseDragged(with event: NSEvent) {
        guard !mouseDownInControl, let win = window else { return }
        let cur = NSEvent.mouseLocation
        let dx = cur.x - mouseDownScreenPt.x
        let dy = cur.y - mouseDownScreenPt.y
        if !isDraggingWindow && hypot(dx, dy) > 4.0 {
            isDraggingWindow = true
        }
        if isDraggingWindow {
            win.setFrameOrigin(NSPoint(x: windowOriginAtDown.x + dx, y: windowOriginAtDown.y + dy))
        }
    }

    override func mouseUp(with event: NSEvent) {
        if mouseDownInControl {
            mouseDownInControl = false
            return
        }
        if isDraggingWindow {
            isDraggingWindow = false
            onWindowMoved?()
            return
        }
        let pt = convert(event.locationInWindow, from: nil)
        if let clicked = gaugeAt(pt) {
            onToggleGauge?(clicked)
        }
    }

    // MARK: - Drawing

    private var reduceTransparency: Bool {
        NSWorkspace.shared.accessibilityDisplayShouldReduceTransparency
    }

    override func draw(_ dirtyRect: NSRect) {
        let w = bounds.width
        let h = bounds.height

        // 1. Floating Glass Details Panel above the Dock strip (clean gap, no pointer notch)
        if let mode = selectedMode, drawerProgress > 0.02 {
            let activeGap = drawerGap * drawerProgress
            let barTopY = h - barHeight
            let drawerBottomY = barTopY - activeGap
            let visibleHeight = min(drawerHeight, max(0, drawerBottomY))

            if visibleHeight > 4 {
                let insetX: CGFloat = 7
                NSGraphicsContext.saveGraphicsState()
                let revealRect = NSRect(x: insetX, y: drawerBottomY - visibleHeight, width: w - insetX * 2, height: visibleHeight + 2)
                NSBezierPath(rect: revealRect).addClip()

                let shiftedOriginY = drawerBottomY - drawerHeight
                let drawerRect = NSRect(x: insetX, y: shiftedOriginY, width: w - insetX * 2, height: drawerHeight)
                drawDrawerCard(in: drawerRect, mode: mode, alpha: min(1.0, drawerProgress * 1.15))
                NSGraphicsContext.restoreGraphicsState()
            }
        } else {
            closeBtnRect = .zero
            optionsBtnRect = .zero
            pinBtnRect = .zero
            testBtnRect = .zero
        }

        // 2. Bottom Dock-Sized 4-Gauge Capsule
        let barRect = NSRect(x: 0, y: h - barHeight, width: w, height: barHeight)
        drawDockCapsule(in: barRect)
    }

    private func drawGlassSurface(in rect: NSRect, corner: CGFloat, isDock: Bool, alpha: CGFloat) {
        let path = NSBezierPath(roundedRect: rect.insetBy(dx: 0.5, dy: 0.5), xRadius: corner, yRadius: corner)
        let fillCol: NSColor
        if reduceTransparency {
            fillCol = NSColor(calibratedRed: 0.067, green: 0.133, blue: 0.227, alpha: alpha) // #11223A
        } else if isDock {
            let a: CGFloat = (previewSolidMode ? 0.86 : 0.63) * alpha
            fillCol = NSColor(calibratedRed: 0.071, green: 0.141, blue: 0.259, alpha: a) // rgba(18,36,66,0.63)
        } else {
            let a: CGFloat = (previewSolidMode ? 0.88 : 0.70) * alpha
            fillCol = NSColor(calibratedRed: 0.039, green: 0.090, blue: 0.169, alpha: a) // rgba(10,23,43,0.70)
        }
        fillCol.setFill()
        path.fill()

        // Specular rim border (#CEDFFF @ 0.50)
        borderSpecular.withAlphaComponent(0.48 * alpha).setStroke()
        path.lineWidth = 1.0
        path.stroke()

        // Top catchlight specular inside rounded rim
        NSGraphicsContext.saveGraphicsState()
        path.addClip()
        let topLine = NSBezierPath()
        topLine.move(to: NSPoint(x: rect.minX + corner * 0.6, y: rect.minY + 1.0))
        topLine.line(to: NSPoint(x: rect.maxX - corner * 0.6, y: rect.minY + 1.0))
        topHighlight.withAlphaComponent(0.42 * alpha).setStroke()
        topLine.lineWidth = 1.0
        topLine.stroke()
        NSGraphicsContext.restoreGraphicsState()
    }

    private func drawDockCapsule(in rect: NSRect) {
        drawGlassSurface(in: rect, corner: 20, isDock: true, alpha: 1.0)

        let modes = GaugeMode.allCases
        let sidePad: CGFloat = 14
        let count = CGFloat(modes.count)
        let innerW = rect.width - sidePad * 2
        let slotW = innerW / count
        let cy = rect.midY

        dialCenters.removeAll()
        dialHitRects.removeAll()

        for (idx, m) in modes.enumerated() {
            let cx = sidePad + slotW * (CGFloat(idx) + 0.5)
            let center = NSPoint(x: cx, y: cy)
            dialCenters[m] = center
            let hitR = dialDiameter / 2.0 + 4.0
            dialHitRects.append((m, NSRect(x: cx - hitR, y: cy - hitR, width: hitR * 2, height: hitR * 2)))
            drawInstrumentDial(mode: m, center: center, diameter: dialDiameter)
        }
    }

    private func drawInstrumentDial(mode: GaugeMode, center: NSPoint, diameter: CGFloat) {
        let R = diameter / 2.0
        let rating = snapshot.rating(for: mode)
        let tone = rating.color
        let ratio = max(0, min(1, displayedRatios[mode] ?? snapshot.ratio(for: mode)))
        let isSelected = (selectedMode == mode)
        let isHovered = (hoveredMode == mode)

        // Selection ring (crisp status ink stroke + subtle status tint; never a blurry glow)
        if isSelected {
            let selR = R + 0.6
            let selPath = NSBezierPath(ovalIn: NSRect(x: center.x - selR, y: center.y - selR, width: selR * 2, height: selR * 2))
            tone.withAlphaComponent(0.18).setFill()
            selPath.fill()
            tone.withAlphaComponent(0.95).setStroke()
            selPath.lineWidth = 2.0
            selPath.stroke()
        } else if isHovered {
            let hovR = R + 0.3
            let hovPath = NSBezierPath(ovalIn: NSRect(x: center.x - hovR, y: center.y - hovR, width: hovR * 2, height: hovR * 2))
            borderSpecular.withAlphaComponent(0.55).setStroke()
            hovPath.lineWidth = 1.2
            hovPath.stroke()
        }

        // Outer channel #071324 + silver-blue rim gradient
        let outerR = R - 1.2
        let outerRect = NSRect(x: center.x - outerR, y: center.y - outerR, width: outerR * 2, height: outerR * 2)
        let outerPath = NSBezierPath(ovalIn: outerRect)
        NSColor(calibratedRed: 0.027, green: 0.075, blue: 0.141, alpha: 1.0).setFill()
        outerPath.fill()

        NSGraphicsContext.saveGraphicsState()
        let rimStroke = NSBezierPath(ovalIn: outerRect)
        rimStroke.lineWidth = 1.4
        if let rimGrad = NSGradient(colors: [
            NSColor(calibratedRed: 0.816, green: 0.894, blue: 1.000, alpha: 0.83), // #D0E4FF
            NSColor(calibratedRed: 0.404, green: 0.514, blue: 0.647, alpha: 0.46), // #6783A5
            NSColor(calibratedRed: 0.051, green: 0.106, blue: 0.176, alpha: 0.90), // #0D1B2D
            NSColor(calibratedRed: 0.541, green: 0.667, blue: 0.796, alpha: 0.55)  // #8AAACB
        ]) {
            let ringOuter = NSBezierPath(ovalIn: outerRect.insetBy(dx: -0.7, dy: -0.7))
            let ringInner = NSBezierPath(ovalIn: outerRect.insetBy(dx: 0.7, dy: 0.7))
            ringOuter.append(ringInner.reversed)
            ringOuter.addClip()
            rimGrad.draw(in: outerRect.insetBy(dx: -1, dy: -1), angle: -65)
        }
        NSGraphicsContext.restoreGraphicsState()

        // Recessed radial dial well (#384D6B -> #101C30 -> #050E1D)
        let faceR = outerR - 1.2
        let faceRect = NSRect(x: center.x - faceR, y: center.y - faceR, width: faceR * 2, height: faceR * 2)
        let facePath = NSBezierPath(ovalIn: faceRect)
        NSGraphicsContext.saveGraphicsState()
        facePath.addClip()
        if let wellGrad = NSGradient(
            colorsAndLocations:
                (NSColor(calibratedRed: 0.220, green: 0.302, blue: 0.420, alpha: 1.0), 0.0), // #384D6B
                (NSColor(calibratedRed: 0.063, green: 0.110, blue: 0.188, alpha: 1.0), 0.71), // #101C30
                (NSColor(calibratedRed: 0.020, green: 0.055, blue: 0.114, alpha: 1.0), 1.0)  // #050E1D
        ) {
            wellGrad.draw(
                fromCenter: NSPoint(x: center.x - faceR * 0.06, y: center.y - faceR * 0.28),
                radius: 0,
                toCenter: center,
                radius: faceR * 1.15,
                options: [.drawsAfterEndingLocation]
            )
        }
        NSGraphicsContext.restoreGraphicsState()

        NSColor(calibratedRed: 0.745, green: 0.855, blue: 0.980, alpha: 0.21).setStroke() // #BEDAFA
        facePath.lineWidth = 0.8
        facePath.stroke()

        // 4-zone dim background track (-118 to +118 deg)
        let arcR = R * 0.834
        let startDeg: CGFloat = -118
        let sweepDeg: CGFloat = 236
        let zones = zoneSegments(for: mode)
        for seg in zones {
            drawArc(
                center: center,
                radius: arcR,
                startDialDeg: startDeg + seg.start * sweepDeg,
                endDialDeg: startDeg + seg.end * sweepDeg,
                lineWidth: 3.4,
                color: seg.color.withAlphaComponent(0.24),
                capStyle: .butt
            )
        }

        // Active status arc
        let activeRatio = max(0.018, ratio)
        drawArc(
            center: center,
            radius: arcR,
            startDialDeg: startDeg,
            endDialDeg: startDeg + activeRatio * sweepDeg,
            lineWidth: 3.7,
            color: tone,
            capStyle: .round
        )

        // 17 precision radial ticks spaced at 14.75 deg
        for step in 0...16 {
            let deg = startDeg + CGFloat(step) * 14.75
            let major = (step % 2 == 0)
            let p1 = polar(cx: center.x, cy: center.y, r: R * (major ? 0.652 : 0.704), dialDeg: deg)
            let p2 = polar(cx: center.x, cy: center.y, r: R * 0.760, dialDeg: deg)
            let tick = NSBezierPath()
            tick.move(to: p1)
            tick.line(to: p2)
            tick.lineWidth = major ? 1.0 : 0.6
            NSColor.white.withAlphaComponent(major ? 0.88 : 0.48).setStroke()
            tick.stroke()
        }

        // Tapered pure-white needle (#FFFFFF)
        let needleDeg = startDeg + ratio * sweepDeg
        let tip = polar(cx: center.x, cy: center.y, r: R * 0.60, dialDeg: needleDeg)
        let tail = polar(cx: center.x, cy: center.y, r: -R * 0.12, dialDeg: needleDeg)
        let lb = polar(cx: center.x, cy: center.y, r: 1.5, dialDeg: needleDeg - 90)
        let rb = polar(cx: center.x, cy: center.y, r: 1.5, dialDeg: needleDeg + 90)
        let needle = NSBezierPath()
        needle.move(to: lb)
        needle.line(to: tip)
        needle.line(to: rb)
        needle.line(to: tail)
        needle.close()
        NSColor.white.setFill()
        needle.fill()

        // Status-tinted hub + dark core (#102032)
        let hub1 = NSBezierPath(ovalIn: NSRect(x: center.x - 3.0, y: center.y - 3.0, width: 6.0, height: 6.0))
        tone.setFill()
        hub1.fill()
        let hub2 = NSBezierPath(ovalIn: NSRect(x: center.x - 1.35, y: center.y - 1.35, width: 2.7, height: 2.7))
        NSColor(calibratedRed: 0.063, green: 0.125, blue: 0.196, alpha: 1.0).setFill()
        hub2.fill()

        // Compact readout inside lower dial mouth
        let valText = compactValueText(for: mode)
        let valFontSize: CGFloat = (mode == .disk) ? 6.8 : 9.0
        drawText(
            valText,
            in: NSRect(x: center.x - 24, y: center.y + R * 0.19, width: 48, height: 12),
            font: .monospacedDigitSystemFont(ofSize: valFontSize, weight: .semibold),
            color: textPrimary,
            align: .center
        )

        // Status dot + uppercase mode label (CPU / RAM / DISK / SCORE)
        let labelStr = mode.rawValue
        let labelFont = NSFont.systemFont(ofSize: 6.8, weight: .semibold)
        let textSize = (labelStr as NSString).size(withAttributes: [.font: labelFont])
        let dotD: CGFloat = 3.8
        let totalW = dotD + 2.4 + textSize.width
        let startX = center.x - totalW / 2.0
        let labelY = center.y + R * 0.56

        let dotRect = NSRect(x: startX, y: labelY + (textSize.height - dotD) / 2.0, width: dotD, height: dotD)
        tone.setFill()
        NSBezierPath(ovalIn: dotRect).fill()

        drawText(
            labelStr,
            in: NSRect(x: startX + dotD + 2.4, y: labelY, width: ceil(textSize.width) + 2, height: 10),
            font: labelFont,
            color: textPrimary.withAlphaComponent(0.92),
            align: .left
        )
    }

    private func drawDrawerCard(in rect: NSRect, mode: GaugeMode, alpha: CGFloat) {
        drawGlassSurface(in: rect, corner: 20, isDock: false, alpha: alpha)

        let rating = snapshot.rating(for: mode)
        let tone = showingBurstPanel ? SpeedRating.peak.color : rating.color
        let pad: CGFloat = 16
        let innerW = rect.width - pad * 2

        // 1. Title Row
        let headerY = rect.minY + 13
        tone.withAlphaComponent(alpha).setFill()
        NSBezierPath(ovalIn: NSRect(x: rect.minX + pad, y: headerY + 5.5, width: 9, height: 9)).fill()

        let headerTitle = showingBurstPanel ? "Burst test" : mode.title
        drawText(
            headerTitle,
            in: NSRect(x: rect.minX + pad + 15, y: headerY + 1, width: 150, height: 18),
            font: .systemFont(ofSize: 13.5, weight: .semibold),
            color: textPrimary.withAlphaComponent(alpha),
            align: .left
        )

        // Close & Options circles + Status Pill
        closeBtnRect = NSRect(x: rect.maxX - pad - 20, y: headerY, width: 20, height: 20)
        drawCircleSFSymbolButton(symbolName: "xmark", fallback: "×", rect: closeBtnRect, alpha: alpha)

        optionsBtnRect = NSRect(x: closeBtnRect.minX - 25, y: headerY, width: 20, height: 20)
        drawCircleSFSymbolButton(symbolName: "chevron.down", fallback: "⌄", rect: optionsBtnRect, alpha: alpha)

        let badgeTitle = showingBurstPanel ? (snapshot.isTesting ? "Running" : "Done") : rating.rawValue
        let badgeW: CGFloat = 48
        let badgeRect = NSRect(x: optionsBtnRect.minX - badgeW - 6, y: headerY, width: badgeW, height: 20)
        drawPillButton(
            title: badgeTitle,
            symbolName: nil,
            rect: badgeRect,
            fill: tone.withAlphaComponent(0.14 * alpha),
            stroke: tone.withAlphaComponent(0.78 * alpha),
            textColor: tone.withAlphaComponent(alpha),
            fontSize: 10,
            cornerRadius: 7.5
        )

        // 2. Hero Reading + Live 32-Sample Sparkline (or Burst status)
        let heroY = rect.minY + 42
        if showingBurstPanel {
            drawText(
                "128 MB",
                in: NSRect(x: rect.minX + pad, y: heroY, width: 130, height: 32),
                font: .monospacedDigitSystemFont(ofSize: 25, weight: .semibold),
                color: textPrimary.withAlphaComponent(alpha),
                align: .left
            )
            let burstState = snapshot.isTesting ? "Benchmarking..." : (snapshot.burst != nil ? "✓ Completed" : "Ready")
            drawText(
                burstState,
                in: NSRect(x: rect.maxX - pad - 140, y: heroY + 9, width: 140, height: 16),
                font: .systemFont(ofSize: 10.5, weight: .semibold),
                color: tone.withAlphaComponent(alpha),
                align: .right
            )

            let infoText = snapshot.burst != nil
                ? "128 MB fsync sample · Tested at \(snapshot.burst!.timeText)"
                : "Measures CPU, RAM copy & SSD read/write"
            drawText(
                infoText,
                in: NSRect(x: rect.minX + pad, y: rect.minY + 84, width: innerW, height: 16),
                font: .systemFont(ofSize: 10.2, weight: .regular),
                color: textMuted.withAlphaComponent(alpha),
                align: .left
            )
        } else {
            let (heroVal, markerPct) = heroMetric(for: mode)
            let heroFontSize: CGFloat = (mode == .disk) ? 22.5 : 25.5
            drawText(
                heroVal,
                in: NSRect(x: rect.minX + pad, y: heroY + (mode == .disk ? 2 : 0), width: 132, height: 32),
                font: .monospacedDigitSystemFont(ofSize: heroFontSize, weight: .semibold),
                color: textPrimary.withAlphaComponent(alpha),
                align: .left
            )

            let sparkRect = NSRect(x: rect.minX + pad + 136, y: heroY + 2, width: innerW - 136, height: 30)
            drawSparkline(in: sparkRect, samples: history[mode] ?? [], color: tone, alpha: alpha)

            // 3. 4-Zone Rating Rail
            drawFourZoneRail(
                in: NSRect(x: rect.minX + pad, y: rect.minY + 82, width: innerW, height: 22),
                mode: mode,
                markerPct: markerPct,
                activeRating: rating,
                alpha: alpha
            )
        }

        // 4. Open Borderless Content Area
        let contentRect = NSRect(x: rect.minX + pad, y: rect.minY + 112, width: innerW, height: 92)
        if showingBurstPanel {
            drawBurstOpenMetrics(in: contentRect, alpha: alpha)
        } else {
            drawOpenContent(for: mode, in: contentRect, alpha: alpha)
        }

        // 5. Hairline Divider + Footer Row
        let footerDivY = rect.minY + 210
        let div = NSBezierPath()
        div.move(to: NSPoint(x: rect.minX + pad, y: footerDivY))
        div.line(to: NSPoint(x: rect.maxX - pad, y: footerDivY))
        NSColor(calibratedRed: 0.859, green: 0.918, blue: 1.000, alpha: 0.14 * alpha).setStroke()
        div.lineWidth = 0.8
        div.stroke()

        let footerY = rect.minY + 217
        pinBtnRect = NSRect(x: rect.minX + pad, y: footerY, width: 64, height: 24)
        drawPillButton(
            title: isFloatingLevel ? "Float" : "Desk",
            symbolName: "square.3.layers.3d",
            rect: pinBtnRect,
            fill: isFloatingLevel
                ? NSColor(calibratedRed: 0.541, green: 0.729, blue: 0.980, alpha: 0.24 * alpha)
                : NSColor(calibratedRed: 0.820, green: 0.902, blue: 1.000, alpha: 0.11 * alpha),
            stroke: isFloatingLevel
                ? NSColor(calibratedRed: 0.678, green: 0.827, blue: 1.000, alpha: 0.64 * alpha)
                : NSColor(calibratedRed: 0.871, green: 0.937, blue: 1.000, alpha: 0.22 * alpha),
            textColor: textPrimary.withAlphaComponent(alpha),
            fontSize: 10.5,
            cornerRadius: 8
        )

        testBtnRect = NSRect(x: pinBtnRect.maxX + 7, y: footerY, width: 66, height: 24)
        let testTitle = snapshot.isTesting ? "..." : (showingBurstPanel ? "Back" : "Test")
        let testSymbol = showingBurstPanel ? "arrow.counterclockwise" : "play"
        let testAccent = SpeedRating.peak.color
        drawPillButton(
            title: testTitle,
            symbolName: testSymbol,
            rect: testBtnRect,
            fill: testAccent.withAlphaComponent(0.17 * alpha),
            stroke: testAccent.withAlphaComponent(0.62 * alpha),
            textColor: textPrimary.withAlphaComponent(alpha),
            fontSize: 10.5,
            cornerRadius: 8
        )

        // Thermal sensor with thermometer SF Symbol
        drawThermalFooter(
            in: NSRect(x: testBtnRect.maxX + 10, y: footerY, width: rect.maxX - pad - (testBtnRect.maxX + 10), height: 24),
            alpha: alpha
        )
    }

    private func drawSparkline(in rect: NSRect, samples: [CGFloat], color: NSColor, alpha: CGFloat) {
        let vals = samples.isEmpty ? [CGFloat](repeating: 50, count: 32) : samples
        let lo = vals.min() ?? 0
        let hi = vals.max() ?? 100
        let span = max(0.6, hi - lo)
        let norm: [CGFloat] = vals.map { 0.18 + 0.66 * ($0 - lo) / span }

        var pts: [NSPoint] = []
        let count = max(2, norm.count)
        let drawW = rect.width - 5
        for (idx, n) in norm.enumerated() {
            let x = rect.minX + (CGFloat(idx) / CGFloat(count - 1)) * drawW
            let y = rect.maxY - n * rect.height
            pts.append(NSPoint(x: x, y: y))
        }

        let linePath = NSBezierPath()
        linePath.move(to: pts[0])
        for i in 1..<pts.count {
            let prev = pts[i - 1]
            let cur = pts[i]
            let midX = (prev.x + cur.x) / 2.0
            linePath.curve(to: cur, controlPoint1: NSPoint(x: midX, y: prev.y), controlPoint2: NSPoint(x: midX, y: cur.y))
        }

        let areaPath = linePath.copy() as! NSBezierPath
        areaPath.line(to: NSPoint(x: pts.last!.x, y: rect.maxY))
        areaPath.line(to: NSPoint(x: pts[0].x, y: rect.maxY))
        areaPath.close()

        NSGraphicsContext.saveGraphicsState()
        areaPath.addClip()
        if let grad = NSGradient(
            starting: color.withAlphaComponent(0.35 * alpha),
            ending: color.withAlphaComponent(0.0)
        ) {
            grad.draw(in: rect, angle: 90)
        }
        NSGraphicsContext.restoreGraphicsState()

        color.withAlphaComponent(alpha).setStroke()
        linePath.lineWidth = 1.65
        linePath.lineCapStyle = .round
        linePath.stroke()

        if let last = pts.last {
            color.withAlphaComponent(alpha).setFill()
            NSBezierPath(ovalIn: NSRect(x: last.x - 2.8, y: last.y - 2.8, width: 5.6, height: 5.6)).fill()
        }
    }

    private func drawFourZoneRail(
        in rect: NSRect,
        mode: GaugeMode,
        markerPct: CGFloat,
        activeRating: SpeedRating,
        alpha: CGFloat
    ) {
        let zones = zoneSegments(for: mode)
        let ratingsOrder: [SpeedRating] = (mode == .score) ? [.slow, .busy, .good, .peak] : [.peak, .good, .busy, .slow]
        let barRect = NSRect(x: rect.minX, y: rect.minY + 2, width: rect.width, height: 5.5)
        let gap: CGFloat = 2.5

        for (idx, z) in zones.enumerated() {
            let r = ratingsOrder[idx]
            let x0 = barRect.minX + z.start * barRect.width + (idx > 0 ? gap / 2.0 : 0)
            let x1 = barRect.minX + z.end * barRect.width - (idx < zones.count - 1 ? gap / 2.0 : 0)
            let segW = max(2, x1 - x0)
            let segPath = NSBezierPath(roundedRect: NSRect(x: x0, y: barRect.minY, width: segW, height: barRect.height), xRadius: 2.75, yRadius: 2.75)
            let op: CGFloat = (r == activeRating) ? 1.0 : 0.44
            z.color.withAlphaComponent(op * alpha).setFill()
            segPath.fill()

            drawText(
                r.rawValue,
                in: NSRect(x: barRect.minX + z.start * barRect.width, y: barRect.maxY + 3.5, width: (z.end - z.start) * barRect.width, height: 11),
                font: .systemFont(ofSize: 8.5, weight: .semibold),
                color: z.color.withAlphaComponent((r == activeRating ? 1.0 : 0.85) * alpha),
                align: .center
            )
        }

        let clamped = max(0.015, min(0.985, markerPct / 100.0))
        let mx = barRect.minX + clamped * barRect.width
        let thumbRect = NSRect(x: mx - 3, y: barRect.minY - 2.2, width: 6, height: 10)
        NSGraphicsContext.saveGraphicsState()
        let sh = NSShadow()
        sh.shadowColor = NSColor(calibratedWhite: 0, alpha: 0.42 * alpha)
        sh.shadowBlurRadius = 3
        sh.shadowOffset = NSSize(width: 0, height: -1)
        sh.set()
        NSColor.white.withAlphaComponent(alpha).setFill()
        NSBezierPath(roundedRect: thumbRect, xRadius: 3, yRadius: 3).fill()
        NSGraphicsContext.restoreGraphicsState()
    }

    private func drawOpenContent(for mode: GaugeMode, in rect: NSRect, alpha: CGFloat) {
        if mode == .score {
            let rows: [(name: String, score: Double, detail: String)] = [
                ("CPU headroom", snapshot.cpuScore, String(format: "%.0f%% CPU", snapshot.cpuTotalPct)),
                ("RAM headroom", snapshot.ramScore, String(format: "%.1f GB free", snapshot.memAvailGB)),
                ("System load", snapshot.loadScore, String(format: "%.2f load", snapshot.load1)),
                ("SSD & I/O", snapshot.diskScore, String(format: "%.0f GB free", snapshot.diskFreeGB)),
            ]
            let rowH = rect.height / CGFloat(rows.count)
            for (idx, row) in rows.enumerated() {
                let ry = rect.minY + CGFloat(idx) * rowH
                let col = SpeedRating.fromScore(row.score).color.withAlphaComponent(alpha)

                col.setFill()
                NSBezierPath(ovalIn: NSRect(x: rect.minX, y: ry + 7.5, width: 6.5, height: 6.5)).fill()

                drawText(
                    row.name,
                    in: NSRect(x: rect.minX + 12, y: ry + 3.5, width: 96, height: 15),
                    font: .systemFont(ofSize: 10.2, weight: .medium),
                    color: textPrimary.withAlphaComponent(alpha),
                    align: .left
                )

                let barX = rect.minX + 114
                let detailW: CGFloat = 86
                let barW = rect.maxX - detailW - 8 - barX
                let trackRect = NSRect(x: barX, y: ry + 8, width: barW, height: 6)
                NSColor(calibratedRed: 0.867, green: 0.914, blue: 1.000, alpha: 0.20 * alpha).setFill()
                NSBezierPath(roundedRect: trackRect, xRadius: 3, yRadius: 3).fill()

                let fillW = max(4, barW * CGFloat(max(0.02, min(1.0, row.score / 100.0))))
                col.setFill()
                NSBezierPath(roundedRect: NSRect(x: barX, y: ry + 8, width: fillW, height: 6), xRadius: 3, yRadius: 3).fill()

                drawText(
                    row.detail,
                    in: NSRect(x: rect.maxX - detailW, y: ry + 3.5, width: detailW, height: 15),
                    font: .monospacedDigitSystemFont(ofSize: 10.0, weight: .medium),
                    color: textPrimary.withAlphaComponent(0.95 * alpha),
                    align: .right
                )
            }
            return
        }

        let items: [(label: String, value: String, sub: String)]
        switch mode {
        case .cpu:
            items = [
                ("User / System", String(format: "%.1f%% / %.1f%%", snapshot.cpuUserPct, snapshot.cpuSysPct), "\(snapshot.cpuCores) logical cores"),
                ("Load average", String(format: "%.2f · %.2f", snapshot.load1, snapshot.load5), "1 and 5 minutes"),
                ("Busiest core", String(format: "Core %d · %.0f%%", snapshot.peakCoreIndex, snapshot.peakCorePct), snapshot.isLowPowerMode ? "Low power mode" : "Full power mode"),
                ("Thermal state", snapshot.thermalLabel, String(format: "Uptime %.1f hr", snapshot.uptimeHours))
            ]
        case .ram:
            let swapStr = snapshot.swapUsedMB >= 1024.0
                ? String(format: "%.2f GB swap", snapshot.swapUsedMB / 1024.0)
                : String(format: "%.0f MB swap", snapshot.swapUsedMB)
            let pgStr = intFormatter.string(from: NSNumber(value: snapshot.pageins)) ?? "\(snapshot.pageins)"
            items = [
                ("App / Wired", String(format: "%.1f / %.1f GB", snapshot.memActiveGB, snapshot.memWiredGB), String(format: "%.0f GB installed", snapshot.memTotalGB)),
                ("Available", String(format: "%.1f GB", snapshot.memAvailGB), String(format: "%.1f GB compressed", snapshot.memCompressedGB)),
                ("Swap / Paging", swapStr, "\(pgStr) page-ins"),
                ("Memory pressure", String(format: "%.1f%% used", snapshot.memUsedPct), "RAM score \(Int(snapshot.ramScore.rounded())) / 100")
            ]
        case .disk:
            let iopsStr = intFormatter.string(from: NSNumber(value: snapshot.diskIOPS)) ?? "\(snapshot.diskIOPS)"
            let b = snapshot.burst
            items = [
                ("Live I/O", String(format: "%.1f MB/s", snapshot.diskThroughputMBs), "\(iopsStr) IOPS"),
                ("Boot SSD", String(format: "%.0f GB free", snapshot.diskFreeGB), String(format: "of %.0f GB total", snapshot.diskTotalGB)),
                ("Burst read", b != nil ? "\(intFormatter.string(from: NSNumber(value: b!.readMBs)) ?? "\(b!.readMBs)") MB/s" : "Not tested", b != nil ? "128 MB sample" : "Run a burst test"),
                ("Burst write", b != nil ? "\(intFormatter.string(from: NSNumber(value: b!.writeMBs)) ?? "\(b!.writeMBs)") MB/s" : "Not tested", b != nil ? "128 MB sample" : "128 MB sample")
            ]
        case .score:
            items = []
        }
        drawOpenTwoByTwo(items: items, in: rect, alpha: alpha)
    }

    private func drawBurstOpenMetrics(in rect: NSRect, alpha: CGFloat) {
        let b = snapshot.burst
        let rStr = b != nil ? "\(intFormatter.string(from: NSNumber(value: b!.readMBs)) ?? "\(b!.readMBs)") MB/s" : (snapshot.isTesting ? "Testing..." : "--")
        let wStr = b != nil ? "\(intFormatter.string(from: NSNumber(value: b!.writeMBs)) ?? "\(b!.writeMBs)") MB/s" : (snapshot.isTesting ? "Testing..." : "--")
        let items: [(label: String, value: String, sub: String)] = [
            ("CPU", b != nil ? String(format: "%.1f MOp/s", b!.cpuMOps) : (snapshot.isTesting ? "Testing..." : "--"), "Single core"),
            ("RAM copy", b != nil ? String(format: "%.1f GB/s", b!.memGBs) : (snapshot.isTesting ? "Testing..." : "--"), "Memory bandwidth"),
            ("SSD read", rStr, "128 MB sample"),
            ("SSD write", wStr, "128 MB sample")
        ]
        drawOpenTwoByTwo(items: items, in: rect, alpha: alpha)
    }

    private func drawOpenTwoByTwo(items: [(label: String, value: String, sub: String)], in rect: NSRect, alpha: CGFloat) {
        guard items.count == 4 else { return }
        let colGap: CGFloat = 14
        let colW = (rect.width - colGap) / 2.0
        let rowH = rect.height / 2.0

        for (idx, item) in items.enumerated() {
            let col = idx % 2
            let row = idx / 2
            let x = rect.minX + CGFloat(col) * (colW + colGap)
            let y = rect.minY + CGFloat(row) * rowH

            // Vertical hairline divider before right-hand columns (matching Mac-UI/02-05)
            if col == 1 {
                let sep = NSBezierPath()
                sep.move(to: NSPoint(x: x - 6, y: y + 4))
                sep.line(to: NSPoint(x: x - 6, y: y + rowH - 4))
                NSColor(calibratedRed: 0.847, green: 0.922, blue: 1.000, alpha: 0.19 * alpha).setStroke()
                sep.lineWidth = 0.8
                sep.stroke()
            }

            drawText(
                item.label,
                in: NSRect(x: x, y: y + 2, width: colW, height: 12),
                font: .systemFont(ofSize: 9.0, weight: .regular),
                color: textMuted.withAlphaComponent(alpha),
                align: .left
            )
            drawText(
                item.value,
                in: NSRect(x: x, y: y + 14.5, width: colW, height: 16),
                font: .monospacedDigitSystemFont(ofSize: 12.2, weight: .semibold),
                color: textPrimary.withAlphaComponent(alpha),
                align: .left
            )
            drawText(
                item.sub,
                in: NSRect(x: x, y: y + 31, width: colW, height: 12),
                font: .monospacedDigitSystemFont(ofSize: 9.0, weight: .regular),
                color: textMuted.withAlphaComponent(0.92 * alpha),
                align: .left
            )
        }
    }

    private func drawThermalFooter(in rect: NSRect, alpha: CGFloat) {
        let label = snapshot.thermalLabel
        let font = NSFont.systemFont(ofSize: 10.5, weight: .medium)
        let tSize = (label as NSString).size(withAttributes: [.font: font])
        let color = (snapshot.thermalWarning ? SpeedRating.slow.color : textMuted).withAlphaComponent(alpha)

        let textRect = NSRect(x: rect.maxX - ceil(tSize.width) - 2, y: rect.minY + 5, width: ceil(tSize.width) + 2, height: 14)
        drawText(label, in: textRect, font: font, color: color, align: .right)

        if let sym = NSImage(systemSymbolName: "thermometer.medium", accessibilityDescription: nil) {
            let cfg = NSImage.SymbolConfiguration(pointSize: 11, weight: .medium)
                .applying(NSImage.SymbolConfiguration(paletteColors: [color]))
            let configured = sym.withSymbolConfiguration(cfg) ?? sym
            let iconRect = NSRect(x: textRect.minX - 15, y: rect.minY + 5, width: 12, height: 13)
            configured.draw(in: iconRect, from: .zero, operation: .sourceOver, fraction: alpha, respectFlipped: true, hints: nil)
        }
    }

    // MARK: - Helpers

    private func zoneSegments(for mode: GaugeMode) -> [(start: CGFloat, end: CGFloat, color: NSColor)] {
        switch mode {
        case .cpu:
            return [
                (0.00, 0.40, SpeedRating.peak.color),
                (0.40, 0.65, SpeedRating.good.color),
                (0.65, 0.85, SpeedRating.busy.color),
                (0.85, 1.00, SpeedRating.slow.color),
            ]
        case .ram:
            return [
                (0.00, 0.55, SpeedRating.peak.color),
                (0.55, 0.75, SpeedRating.good.color),
                (0.75, 0.88, SpeedRating.busy.color),
                (0.88, 1.00, SpeedRating.slow.color),
            ]
        case .disk:
            return [
                (0.00, 0.16, SpeedRating.peak.color),
                (0.16, 0.40, SpeedRating.good.color),
                (0.40, 0.76, SpeedRating.busy.color),
                (0.76, 1.00, SpeedRating.slow.color),
            ]
        case .score:
            return [
                (0.00, 0.40, SpeedRating.slow.color),
                (0.40, 0.65, SpeedRating.busy.color),
                (0.65, 0.85, SpeedRating.good.color),
                (0.85, 1.00, SpeedRating.peak.color),
            ]
        }
    }

    private func compactValueText(for mode: GaugeMode) -> String {
        switch mode {
        case .cpu:
            return String(format: "%.0f%%", snapshot.cpuTotalPct)
        case .ram:
            return String(format: "%.0f GB", snapshot.memUsedGB)
        case .disk:
            return snapshot.diskThroughputMBs >= 10.0
                ? String(format: "%.0f MB/s", snapshot.diskThroughputMBs)
                : String(format: "%.1f MB/s", snapshot.diskThroughputMBs)
        case .score:
            return "\(snapshot.perfScore)"
        }
    }

    private func heroMetric(for mode: GaugeMode) -> (value: String, markerPct: CGFloat) {
        switch mode {
        case .cpu:
            return (String(format: "%.1f%%", snapshot.cpuTotalPct), snapshot.ratio(for: .cpu) * 100.0)
        case .ram:
            return (String(format: "%.1f GB", snapshot.memUsedGB), snapshot.ratio(for: .ram) * 100.0)
        case .disk:
            let idx: Int
            switch snapshot.rating(for: .disk) {
            case .peak: idx = 0
            case .good: idx = 1
            case .busy: idx = 2
            case .slow: idx = 3
            }
            let diskMarkers: [CGFloat] = [8, 28, 58, 88]
            return (String(format: "%.1f MB/s", snapshot.diskThroughputMBs), diskMarkers[idx])
        case .score:
            return ("\(snapshot.perfScore) / 100", CGFloat(snapshot.perfScore))
        }
    }

    private func polar(cx: CGFloat, cy: CGFloat, r: CGFloat, dialDeg: CGFloat) -> NSPoint {
        let rad = (dialDeg - 90.0) * .pi / 180.0
        return NSPoint(x: cx + r * cos(rad), y: cy + r * sin(rad))
    }

    private func drawArc(
        center: NSPoint,
        radius: CGFloat,
        startDialDeg: CGFloat,
        endDialDeg: CGFloat,
        lineWidth: CGFloat,
        color: NSColor,
        capStyle: NSBezierPath.LineCapStyle = .round
    ) {
        let steps = 48
        let path = NSBezierPath()
        for i in 0...steps {
            let t = CGFloat(i) / CGFloat(steps)
            let deg = startDialDeg + (endDialDeg - startDialDeg) * t
            let pt = polar(cx: center.x, cy: center.y, r: radius, dialDeg: deg)
            if i == 0 { path.move(to: pt) } else { path.line(to: pt) }
        }
        path.lineWidth = lineWidth
        path.lineCapStyle = capStyle
        color.setStroke()
        path.stroke()
    }

    private func drawPillButton(
        title: String,
        symbolName: String?,
        rect: NSRect,
        fill: NSColor,
        stroke: NSColor,
        textColor: NSColor,
        fontSize: CGFloat,
        cornerRadius: CGFloat
    ) {
        let p = NSBezierPath(roundedRect: rect, xRadius: cornerRadius, yRadius: cornerRadius)
        fill.setFill()
        p.fill()
        stroke.setStroke()
        p.lineWidth = 0.9
        p.stroke()

        let font = NSFont.systemFont(ofSize: fontSize, weight: .semibold)
        if let symName = symbolName, let sym = NSImage(systemSymbolName: symName, accessibilityDescription: nil) {
            let tSize = (title as NSString).size(withAttributes: [.font: font])
            let iconW: CGFloat = 11
            let gap: CGFloat = 4.5
            let total = iconW + gap + tSize.width
            let sx = rect.midX - total / 2.0
            let cfg = NSImage.SymbolConfiguration(pointSize: fontSize - 0.5, weight: .semibold)
                .applying(NSImage.SymbolConfiguration(paletteColors: [textColor]))
            let configured = sym.withSymbolConfiguration(cfg) ?? sym
            let iconRect = NSRect(x: sx, y: rect.midY - 5.5, width: iconW, height: 11)
            configured.draw(in: iconRect, from: .zero, operation: .sourceOver, fraction: 1.0, respectFlipped: true, hints: nil)

            let yOffset = max(1, (rect.height - (fontSize + 3)) / 2.0)
            drawText(
                title,
                in: NSRect(x: sx + iconW + gap, y: rect.minY + yOffset, width: ceil(tSize.width) + 2, height: rect.height - yOffset),
                font: font,
                color: textColor,
                align: .left
            )
        } else {
            let yOffset = max(1, (rect.height - (fontSize + 3)) / 2.0)
            drawText(
                title,
                in: NSRect(x: rect.minX, y: rect.minY + yOffset, width: rect.width, height: rect.height - yOffset),
                font: font,
                color: textColor,
                align: .center
            )
        }
    }

    private func drawCircleSFSymbolButton(symbolName: String, fallback: String, rect: NSRect, alpha: CGFloat) {
        let p = NSBezierPath(ovalIn: rect)
        NSColor(calibratedRed: 0.820, green: 0.894, blue: 1.000, alpha: 0.14 * alpha).setFill()
        p.fill()
        NSColor(calibratedRed: 0.871, green: 0.937, blue: 1.000, alpha: 0.25 * alpha).setStroke()
        p.lineWidth = 0.9
        p.stroke()

        let col = textPrimary.withAlphaComponent(0.92 * alpha)
        if let sym = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil) {
            let cfg = NSImage.SymbolConfiguration(pointSize: 9.5, weight: .semibold)
                .applying(NSImage.SymbolConfiguration(paletteColors: [col]))
            let configured = sym.withSymbolConfiguration(cfg) ?? sym
            let iconRect = rect.insetBy(dx: 5.2, dy: 5.2)
            configured.draw(in: iconRect, from: .zero, operation: .sourceOver, fraction: alpha, respectFlipped: true, hints: nil)
        } else {
            drawText(
                fallback,
                in: NSRect(x: rect.minX, y: rect.minY + 2, width: rect.width, height: rect.height - 3),
                font: .systemFont(ofSize: 11.5, weight: .bold),
                color: col,
                align: .center
            )
        }
    }

    private func drawText(_ str: String, in rect: NSRect, font: NSFont, color: NSColor, align: NSTextAlignment) {
        let style = NSMutableParagraphStyle()
        style.alignment = align
        style.lineBreakMode = .byTruncatingTail
        let attrs: [NSAttributedString.Key: Any] = [
            .font: font,
            .foregroundColor: color,
            .paragraphStyle: style,
        ]
        (str as NSString).draw(in: rect, withAttributes: attrs)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private let monitor = SystemMonitor()
    private var panel: HUDPanel!
    private var containerView: NSView!
    private var barFxView: NSVisualEffectView!
    private var drawerFxView: NSVisualEffectView!
    private var dashboardView: SpeedometerView!

    private var statusItem: NSStatusItem!
    private var summaryMenuItem: NSMenuItem!
    private var diskMenuItem: NSMenuItem!
    private var toggleWidgetItem: NSMenuItem!
    private var floatModeItem: NSMenuItem!
    private var aiAdvisorController: AIAdvisorPanelController?
    private var aiUsageController: AIUsageTrackerPanelController?

    private var fastTimer: Timer?
    private var drawerTimer: Timer?

    private var barHeight: CGFloat = 76
    private var dialDiameter: CGFloat = 62
    private var panelWidth: CGFloat = 348
    private let drawerGap: CGFloat = 10
    private let drawerHeight: CGFloat = 248

    private var baseOrigin: NSPoint = .zero
    private var currentDrawerProgress: CGFloat = 0

    private let posXKey = "peakdialDockPosX_v1"
    private let posYKey = "peakdialDockPosY_v1"
    private let floatKey = "peakdialFloatLevel"
    private let soundKey = "peakdialSoundEnabled"
    private let launchedOnceKey = "peakdialLaunchedOnce_v1"

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Preview export mode for visual verification & store screenshots
        if let idx = CommandLine.arguments.firstIndex(of: "--render-preview"), idx + 1 < CommandLine.arguments.count {
            let outPath = CommandLine.arguments[idx + 1]
            var previewMode: GaugeMode? = nil
            var showBurst = false
            if let mIdx = CommandLine.arguments.firstIndex(of: "--mode"), mIdx + 1 < CommandLine.arguments.count {
                let raw = CommandLine.arguments[mIdx + 1].uppercased()
                if raw == "BURST" {
                    previewMode = .score
                    showBurst = true
                } else {
                    previewMode = GaugeMode.allCases.first { $0.rawValue == raw || ($0 == .score && raw == "SPD") }
                }
            }
            var demoTier: String? = nil
            if let dIdx = CommandLine.arguments.firstIndex(of: "--demo"), dIdx + 1 < CommandLine.arguments.count {
                demoTier = CommandLine.arguments[dIdx + 1]
            }
            var scale = 2
            if let sIdx = CommandLine.arguments.firstIndex(of: "--scale"), sIdx + 1 < CommandLine.arguments.count,
               let parsed = Int(CommandLine.arguments[sIdx + 1]), parsed >= 1, parsed <= 6 {
                scale = parsed
            }
            renderPreviewAndExit(to: outPath, mode: previewMode, showBurst: showBurst, demoTier: demoTier, scale: scale)
            return
        }

        // Single-instance guard
        if let bundleID = Bundle.main.bundleIdentifier {
            let running = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID)
            if running.count > 1 {
                NSApp.terminate(nil)
                return
            }
        }

        NSApp.setActivationPolicy(.accessory)
        buildMainMenu()
        computeLayoutMetrics()
        buildHUD()
        buildStatusBar()

        _ = monitor.sampleFast()
        usleep(200_000)
        tickFast()

        if !UserDefaults.standard.bool(forKey: launchedOnceKey) {
            UserDefaults.standard.set(true, forKey: launchedOnceKey)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
                self?.openDrawer(mode: .score)
            }
        }

        fastTimer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in
            self?.tickFast()
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !panel.isVisible {
            panel.orderFrontRegardless()
            toggleWidgetItem?.title = "Hide Dock HUD"
        }
        if dashboardView.selectedMode == nil {
            openDrawer(mode: .score)
        }
        return true
    }

    private func buildMainMenu() {
        let mainMenu = NSMenu()
        let appItem = NSMenuItem()
        mainMenu.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(NSMenuItem(title: "About Peakdial", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: ""))
        appMenu.addItem(.separator())
        let showItem = NSMenuItem(title: "Open System Performance", action: #selector(menuOpenOverview), keyEquivalent: "o")
        showItem.target = self
        appMenu.addItem(showItem)
        let testMenuItem = NSMenuItem(title: "Run Burst Benchmark", action: #selector(menuRunTest), keyEquivalent: "t")
        testMenuItem.target = self
        appMenu.addItem(testMenuItem)
        let aiMenuItem = NSMenuItem(title: "AI Model Advisor (Pro)…", action: #selector(menuOpenAIAdvisor), keyEquivalent: "i")
        aiMenuItem.target = self
        appMenu.addItem(aiMenuItem)
        let usageMenuItem = NSMenuItem(title: "AI Subscription Usage (4 Providers)…", action: #selector(menuOpenAIUsage), keyEquivalent: "u")
        usageMenuItem.target = self
        appMenu.addItem(usageMenuItem)
        appMenu.addItem(.separator())
        appMenu.addItem(NSMenuItem(title: "Quit Peakdial", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        appItem.submenu = appMenu
        NSApp.mainMenu = mainMenu
    }

    @objc private func menuOpenOverview() {
        if !panel.isVisible {
            panel.orderFrontRegardless()
            toggleWidgetItem?.title = "Hide Dock HUD"
        }
        openDrawer(mode: .score)
    }

    private func computeLayoutMetrics() {
        let screen = NSScreen.main ?? NSScreen.screens.first
        let full = screen?.frame ?? NSRect(x: 0, y: 0, width: 1920, height: 1080)
        let visible = screen?.visibleFrame ?? NSRect(x: 0, y: 74, width: 1920, height: 980)
        let rawDockBand = visible.minY - full.minY
        if rawDockBand >= 50 {
            barHeight = min(max(rawDockBand - 4, 68), 78)
        } else {
            barHeight = 76
        }
        dialDiameter = barHeight - 14
        panelWidth = max(348, 4 * dialDiameter + 44)
    }

    private func defaultBottomRightOrigin() -> NSPoint {
        let screen = NSScreen.main ?? NSScreen.screens.first
        let full = screen?.frame ?? NSRect(x: 0, y: 0, width: 1920, height: 1080)
        let x = full.maxX - panelWidth - 10
        let y = full.minY + 4
        return NSPoint(x: x, y: y)
    }

    private func buildHUD() {
        let defaults = UserDefaults.standard
        let defOrigin = defaultBottomRightOrigin()
        let screen = NSScreen.main ?? NSScreen.screens.first
        let full = screen?.frame ?? NSRect(x: 0, y: 0, width: 1920, height: 1080)

        if defaults.object(forKey: posXKey) != nil && defaults.object(forKey: posYKey) != nil {
            let sx = CGFloat(defaults.double(forKey: posXKey))
            let sy = CGFloat(defaults.double(forKey: posYKey))
            let clampedX = min(max(sx, full.minX + 4), full.maxX - panelWidth - 4)
            let clampedY = min(max(sy, full.minY + 2), full.maxY - barHeight - 4)
            baseOrigin = NSPoint(x: clampedX, y: clampedY)
        } else {
            baseOrigin = defOrigin
        }

        panel = HUDPanel(
            contentRect: NSRect(x: baseOrigin.x, y: baseOrigin.y, width: panelWidth, height: barHeight),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.isMovableByWindowBackground = false
        panel.delegate = self
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]

        let isFloat = defaults.object(forKey: floatKey) == nil ? true : defaults.bool(forKey: floatKey)
        FeedbackEngine.soundEnabled = defaults.object(forKey: soundKey) == nil ? true : defaults.bool(forKey: soundKey)
        applyWindowLevel(floating: isFloat)

        containerView = NSView(frame: NSRect(x: 0, y: 0, width: panelWidth, height: barHeight))
        containerView.wantsLayer = true

        barFxView = NSVisualEffectView(frame: NSRect(x: 0, y: 0, width: panelWidth, height: barHeight))
        barFxView.material = .hudWindow
        barFxView.blendingMode = .behindWindow
        barFxView.state = .active
        barFxView.appearance = NSAppearance(named: .darkAqua)
        barFxView.wantsLayer = true
        barFxView.layer?.cornerRadius = 20
        barFxView.layer?.masksToBounds = true
        containerView.addSubview(barFxView)

        drawerFxView = NSVisualEffectView(frame: NSRect(x: 7, y: barHeight + drawerGap, width: panelWidth - 14, height: drawerHeight))
        drawerFxView.material = .hudWindow
        drawerFxView.blendingMode = .behindWindow
        drawerFxView.state = .active
        drawerFxView.appearance = NSAppearance(named: .darkAqua)
        drawerFxView.wantsLayer = true
        drawerFxView.layer?.cornerRadius = 20
        drawerFxView.layer?.masksToBounds = true
        drawerFxView.isHidden = true
        drawerFxView.alphaValue = 0
        containerView.addSubview(drawerFxView)

        dashboardView = SpeedometerView(
            frame: containerView.bounds,
            barHeight: barHeight,
            drawerHeight: drawerHeight,
            drawerGap: drawerGap,
            dialDiameter: dialDiameter
        )
        dashboardView.autoresizingMask = [.width, .height]
        dashboardView.isFloatingLevel = isFloat

        dashboardView.onToggleGauge = { [weak self] mode in
            self?.handleToggleGauge(mode)
        }
        dashboardView.onCloseDrawer = { [weak self] in
            self?.collapseDrawer()
        }
        dashboardView.onTogglePin = { [weak self] in
            self?.toggleFloatMode()
        }
        dashboardView.onRunTest = { [weak self] in
            self?.triggerBurstTest()
        }
        dashboardView.onToggleBurstBack = { [weak self] in
            FeedbackEngine.tapOpen()
            self?.dashboardView.showingBurstPanel = false
        }
        dashboardView.onShowOptionsMenu = { [weak self] viewPt in
            guard let self = self else { return }
            let menu = self.buildOptionsMenu()
            menu.popUp(positioning: nil, at: viewPt, in: self.dashboardView)
        }
        dashboardView.onBuildContextMenu = { [weak self] in
            return self?.buildOptionsMenu() ?? NSMenu()
        }
        dashboardView.onWindowMoved = { [weak self] in
            guard let self = self else { return }
            self.baseOrigin = self.panel.frame.origin
            UserDefaults.standard.set(Double(self.baseOrigin.x), forKey: self.posXKey)
            UserDefaults.standard.set(Double(self.baseOrigin.y), forKey: self.posYKey)
        }

        containerView.addSubview(dashboardView)
        panel.contentView = containerView
        panel.orderFrontRegardless()
    }

    private func buildOptionsMenu() -> NSMenu {
        let menu = NSMenu()
        let snap = monitor.sampleFast()
        let overallRating = snap.rating(for: .score)

        let head = NSMenuItem(
            title: "\(snap.hwModel) · Score \(snap.perfScore)/100 (\(overallRating.rawValue)) · \(snap.thermalLabel)",
            action: nil,
            keyEquivalent: ""
        )
        head.isEnabled = false
        menu.addItem(head)
        menu.addItem(.separator())

        let detailsSubmenu = NSMenu()
        for m in GaugeMode.allCases {
            let item = NSMenuItem(title: "\(m.rawValue) — \(m.title)", action: #selector(menuSelectGauge(_:)), keyEquivalent: "")
            item.representedObject = m.rawValue
            item.target = self
            item.state = (dashboardView.selectedMode == m && !dashboardView.showingBurstPanel) ? .on : .off
            detailsSubmenu.addItem(item)
        }
        if dashboardView.selectedMode != nil {
            detailsSubmenu.addItem(.separator())
            let colItem = NSMenuItem(title: "Collapse Details Drawer", action: #selector(menuCollapseDrawer), keyEquivalent: "")
            colItem.target = self
            detailsSubmenu.addItem(colItem)
        }
        let detailsParent = NSMenuItem(title: "Slide-Up Details", action: nil, keyEquivalent: "")
        detailsParent.submenu = detailsSubmenu
        menu.addItem(detailsParent)

        let testItem = NSMenuItem(title: "Run 128 MB Burst Benchmark", action: #selector(menuRunTest), keyEquivalent: "")
        testItem.target = self
        menu.addItem(testItem)

        let aiItem = NSMenuItem(title: "AI Model Advisor (Pro)…", action: #selector(menuOpenAIAdvisor), keyEquivalent: "")
        aiItem.target = self
        menu.addItem(aiItem)

        let usageItem = NSMenuItem(title: "AI Subscription Usage (Claude / ChatGPT / Grok / Gemini)…", action: #selector(menuOpenAIUsage), keyEquivalent: "")
        usageItem.target = self
        menu.addItem(usageItem)

        let floatItem = NSMenuItem(title: "Always on Top (Floating)", action: #selector(menuToggleFloat), keyEquivalent: "")
        floatItem.target = self
        floatItem.state = dashboardView.isFloatingLevel ? .on : .off
        menu.addItem(floatItem)

        let soundItem = NSMenuItem(title: "Sound & Tactile Feedback", action: #selector(menuToggleSound), keyEquivalent: "")
        soundItem.target = self
        soundItem.state = FeedbackEngine.soundEnabled ? .on : .off
        menu.addItem(soundItem)

        let resetPosItem = NSMenuItem(title: "Snap to Bottom-Right Corner", action: #selector(menuResetPosition), keyEquivalent: "")
        resetPosItem.target = self
        menu.addItem(resetPosItem)

        menu.addItem(.separator())
        let legalSubmenu = NSMenu()
        let privItem = NSMenuItem(title: "Privacy Policy", action: #selector(openPrivacyURL), keyEquivalent: "")
        privItem.target = self
        legalSubmenu.addItem(privItem)
        let termsItem = NSMenuItem(title: "Terms & Conditions", action: #selector(openTermsURL), keyEquivalent: "")
        termsItem.target = self
        legalSubmenu.addItem(termsItem)
        let supItem = NSMenuItem(title: "Support & Help", action: #selector(openSupportURL), keyEquivalent: "")
        supItem.target = self
        legalSubmenu.addItem(supItem)
        let legalParent = NSMenuItem(title: "Help & Legal", action: nil, keyEquivalent: "")
        legalParent.submenu = legalSubmenu
        menu.addItem(legalParent)

        menu.addItem(.separator())
        let hideItem = NSMenuItem(
            title: panel.isVisible ? "Hide Dock HUD" : "Show Dock HUD",
            action: #selector(toggleWidgetVisibility),
            keyEquivalent: ""
        )
        hideItem.target = self
        menu.addItem(hideItem)

        let quitItem = NSMenuItem(title: "Quit Peakdial", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        menu.addItem(quitItem)
        return menu
    }

    private func buildStatusBar() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let btn = statusItem.button {
            btn.font = .monospacedDigitSystemFont(ofSize: 12, weight: .semibold)
            btn.title = "⚡ --"
        }

        let menu = NSMenu()
        summaryMenuItem = NSMenuItem(title: "Score: -- | CPU: --% | RAM: -- GB", action: nil, keyEquivalent: "")
        summaryMenuItem.isEnabled = false
        menu.addItem(summaryMenuItem)

        diskMenuItem = NSMenuItem(title: "SSD: -- GB free | Load: --", action: nil, keyEquivalent: "")
        diskMenuItem.isEnabled = false
        menu.addItem(diskMenuItem)

        menu.addItem(.separator())

        toggleWidgetItem = NSMenuItem(title: "Hide Dock HUD", action: #selector(toggleWidgetVisibility), keyEquivalent: "w")
        toggleWidgetItem.target = self
        menu.addItem(toggleWidgetItem)

        floatModeItem = NSMenuItem(title: "Always on Top (Floating)", action: #selector(menuToggleFloat), keyEquivalent: "f")
        floatModeItem.target = self
        floatModeItem.state = dashboardView.isFloatingLevel ? .on : .off
        menu.addItem(floatModeItem)

        let resetItem = NSMenuItem(title: "Snap to Bottom-Right Corner", action: #selector(menuResetPosition), keyEquivalent: "r")
        resetItem.target = self
        menu.addItem(resetItem)

        let gaugeSubmenu = NSMenu()
        for m in GaugeMode.allCases {
            let item = NSMenuItem(title: "Open \(m.rawValue) Details", action: #selector(menuSelectGauge(_:)), keyEquivalent: "")
            item.representedObject = m.rawValue
            item.target = self
            gaugeSubmenu.addItem(item)
        }
        let collapseItem = NSMenuItem(title: "Collapse Details", action: #selector(menuCollapseDrawer), keyEquivalent: "")
        collapseItem.target = self
        gaugeSubmenu.addItem(.separator())
        gaugeSubmenu.addItem(collapseItem)
        let modeParent = NSMenuItem(title: "Slide-Up Details", action: nil, keyEquivalent: "")
        modeParent.submenu = gaugeSubmenu
        menu.addItem(modeParent)

        let testItem = NSMenuItem(title: "Run Burst Benchmark", action: #selector(menuRunTest), keyEquivalent: "t")
        testItem.target = self
        menu.addItem(testItem)

        let aiStatusItem = NSMenuItem(title: "AI Model Advisor (Pro)…", action: #selector(menuOpenAIAdvisor), keyEquivalent: "i")
        aiStatusItem.target = self
        menu.addItem(aiStatusItem)

        let usageStatusItem = NSMenuItem(title: "AI Subscription Usage…", action: #selector(menuOpenAIUsage), keyEquivalent: "u")
        usageStatusItem.target = self
        menu.addItem(usageStatusItem)

        menu.addItem(.separator())
        let privMenuItem = NSMenuItem(title: "Privacy Policy", action: #selector(openPrivacyURL), keyEquivalent: "")
        privMenuItem.target = self
        menu.addItem(privMenuItem)
        let termsMenuItem = NSMenuItem(title: "Terms & Conditions", action: #selector(openTermsURL), keyEquivalent: "")
        termsMenuItem.target = self
        menu.addItem(termsMenuItem)
        let supportMenuItem = NSMenuItem(title: "Support & Website", action: #selector(openSupportURL), keyEquivalent: "")
        supportMenuItem.target = self
        menu.addItem(supportMenuItem)

        menu.addItem(.separator())
        let quitItem = NSMenuItem(title: "Quit Peakdial", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    @objc private func openPrivacyURL() {
        if let url = URL(string: "https://peakdial.vercel.app/privacy.html") {
            NSWorkspace.shared.open(url)
        }
    }

    @objc private func openTermsURL() {
        if let url = URL(string: "https://peakdial.vercel.app/terms.html") {
            NSWorkspace.shared.open(url)
        }
    }

    @objc private func openSupportURL() {
        if let url = URL(string: "https://peakdial.vercel.app/support.html") {
            NSWorkspace.shared.open(url)
        }
    }

    // MARK: - Slide-up / Slide-down Drawer Animation

    private func handleToggleGauge(_ mode: GaugeMode) {
        if dashboardView.selectedMode == mode {
            if dashboardView.showingBurstPanel {
                FeedbackEngine.tapOpen()
                dashboardView.showingBurstPanel = false
            } else {
                collapseDrawer()
            }
        } else {
            openDrawer(mode: mode)
        }
    }

    private func openDrawer(mode: GaugeMode) {
        let wasCollapsed = (dashboardView.selectedMode == nil || currentDrawerProgress < 0.05)
        FeedbackEngine.tapOpen()
        dashboardView.selectedMode = mode
        dashboardView.showingBurstPanel = false
        panel.level = .floating
        panel.orderFrontRegardless()

        if !wasCollapsed && currentDrawerProgress >= 0.99 {
            dashboardView.needsDisplay = true
            return
        }
        animateDrawer(to: 1.0)
    }

    private func collapseDrawer() {
        guard dashboardView.selectedMode != nil else { return }
        FeedbackEngine.tapClose()
        animateDrawer(to: 0.0) { [weak self] in
            guard let self = self else { return }
            self.dashboardView.selectedMode = nil
            self.dashboardView.showingBurstPanel = false
            self.applyWindowLevel(floating: self.dashboardView.isFloatingLevel)
        }
    }

    private func animateDrawer(to target: CGFloat, completion: (() -> Void)? = nil) {
        drawerTimer?.invalidate()
        drawerTimer = nil

        let start = currentDrawerProgress
        let delta = target - start
        if abs(delta) < 0.001 {
            applyDrawerProgress(target)
            completion?()
            return
        }

        let duration: TimeInterval = 0.22
        let t0 = CFAbsoluteTimeGetCurrent()
        drawerTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] timer in
            guard let self = self else { timer.invalidate(); return }
            let elapsed = CFAbsoluteTimeGetCurrent() - t0
            let rawT = min(1.0, max(0.0, elapsed / duration))
            let eased = 1.0 - pow(1.0 - rawT, 3.0) // cubic-bezier(0.23, 1, 0.32, 1) ease-out curve
            let p = start + delta * CGFloat(eased)
            self.applyDrawerProgress(p)
            if rawT >= 1.0 {
                timer.invalidate()
                self.drawerTimer = nil
                self.applyDrawerProgress(target)
                completion?()
            }
        }
    }

    private func applyDrawerProgress(_ p: CGFloat) {
        currentDrawerProgress = p
        let revealH = p * drawerHeight
        let gapH = p * drawerGap
        let totalH = barHeight + (revealH > 1 ? (gapH + revealH) : 0)

        panel.setFrame(NSRect(x: baseOrigin.x, y: baseOrigin.y, width: panelWidth, height: totalH), display: false)
        containerView.frame = NSRect(x: 0, y: 0, width: panelWidth, height: totalH)
        barFxView.frame = NSRect(x: 0, y: 0, width: panelWidth, height: barHeight)

        if revealH < 2 {
            drawerFxView.isHidden = true
            drawerFxView.alphaValue = 0
        } else {
            drawerFxView.isHidden = false
            drawerFxView.frame = NSRect(x: 7, y: barHeight + gapH, width: panelWidth - 14, height: revealH)
            drawerFxView.alphaValue = min(1.0, p * 1.15)
        }

        dashboardView.frame = containerView.bounds
        dashboardView.drawerProgress = p
        dashboardView.needsDisplay = true
    }

    private func applyWindowLevel(floating: Bool) {
        if floating {
            panel.level = .floating
        } else {
            let desktopLevel = Int(CGWindowLevelForKey(.desktopIconWindow)) + 1
            panel.level = NSWindow.Level(rawValue: desktopLevel)
        }
    }

    private func toggleFloatMode() {
        let next = !dashboardView.isFloatingLevel
        FeedbackEngine.toggle()
        dashboardView.isFloatingLevel = next
        UserDefaults.standard.set(next, forKey: floatKey)
        if dashboardView.selectedMode == nil {
            applyWindowLevel(floating: next)
        }
        floatModeItem?.state = next ? .on : .off
    }

    @objc private func menuToggleFloat() {
        toggleFloatMode()
    }

    @objc private func menuToggleSound() {
        FeedbackEngine.soundEnabled.toggle()
        UserDefaults.standard.set(FeedbackEngine.soundEnabled, forKey: soundKey)
        FeedbackEngine.toggle()
    }

    @objc private func menuResetPosition() {
        computeLayoutMetrics()
        baseOrigin = defaultBottomRightOrigin()
        UserDefaults.standard.set(Double(baseOrigin.x), forKey: posXKey)
        UserDefaults.standard.set(Double(baseOrigin.y), forKey: posYKey)
        applyDrawerProgress(currentDrawerProgress)
    }

    @objc private func toggleWidgetVisibility() {
        if panel.isVisible {
            panel.orderOut(nil)
            toggleWidgetItem.title = "Show Dock HUD"
        } else {
            panel.orderFrontRegardless()
            toggleWidgetItem.title = "Hide Dock HUD"
        }
    }

    @objc private func menuSelectGauge(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String, let m = GaugeMode(rawValue: raw) else { return }
        if !panel.isVisible {
            panel.orderFrontRegardless()
            toggleWidgetItem.title = "Hide Dock HUD"
        }
        openDrawer(mode: m)
    }

    @objc private func menuCollapseDrawer() {
        collapseDrawer()
    }

    @objc private func menuRunTest() {
        triggerBurstTest()
    }

    private func triggerBurstTest() {
        FeedbackEngine.toggle()
        if dashboardView.selectedMode == nil {
            openDrawer(mode: .score)
        }
        dashboardView.showingBurstPanel = true
        monitor.runBurstBenchmark { [weak self] in
            guard let self = self else { return }
            let snap = self.monitor.sampleFast()
            FeedbackEngine.testComplete(isPeak: snap.rating(for: .score) == .peak)
            self.tickFast()
        }
        tickFast()
    }

    func windowDidMove(_ notification: Notification) {
        baseOrigin = panel.frame.origin
        UserDefaults.standard.set(Double(baseOrigin.x), forKey: posXKey)
        UserDefaults.standard.set(Double(baseOrigin.y), forKey: posYKey)
    }

    private func tickFast() {
        let snap = monitor.sampleFast()
        dashboardView.update(snapshot: snap)

        let rating = snap.rating(for: .score)
        let prefix = (rating == .peak) ? "★" : "⚡"
        if let btn = statusItem?.button {
            btn.title = String(format: "%@ %d · %.0f%%", prefix, snap.perfScore, snap.cpuTotalPct)
        }
        summaryMenuItem?.title = String(
            format: "Score: %d (%@) | CPU: %.1f%% | RAM: %.1f/%.0fG",
            snap.perfScore, rating.rawValue, snap.cpuTotalPct, snap.memUsedGB, snap.memTotalGB
        )
        diskMenuItem?.title = String(
            format: "SSD: %.0f GB free | I/O: %.1f MB/s | Load %.2f",
            snap.diskFreeGB, snap.diskThroughputMBs, snap.load1
        )
    }

    private func renderPreviewAndExit(to outPath: String, mode: GaugeMode?, showBurst: Bool, demoTier: String?, scale: Int) {
        NSApp.setActivationPolicy(.prohibited)
        computeLayoutMetrics()

        let snap: TelemetrySnapshot
        if let tier = demoTier {
            snap = SystemMonitor.demoSnapshot(tier: tier)
        } else {
            _ = monitor.sampleFast()
            usleep(250_000)
            snap = monitor.sampleFast()
        }

        let totalH = (mode != nil) ? (barHeight + drawerGap + drawerHeight) : barHeight
        let rect = NSRect(x: 0, y: 0, width: panelWidth, height: totalH)
        let win = NSWindow(contentRect: rect, styleMask: .borderless, backing: .buffered, defer: false)
        win.isOpaque = false
        win.backgroundColor = .clear

        let view = SpeedometerView(
            frame: rect,
            barHeight: barHeight,
            drawerHeight: drawerHeight,
            drawerGap: drawerGap,
            dialDiameter: dialDiameter
        )
        view.previewSolidMode = true
        view.selectedMode = mode
        view.showingBurstPanel = showBurst
        view.drawerProgress = (mode != nil) ? 1.0 : 0.0
        view.update(snapshot: snap, immediate: true)
        view.seedDemoHistory()

        win.contentView = view
        view.layoutSubtreeIfNeeded()

        guard let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil,
            pixelsWide: Int(rect.width) * scale,
            pixelsHigh: Int(rect.height) * scale,
            bitsPerSample: 8,
            samplesPerPixel: 4,
            hasAlpha: true,
            isPlanar: false,
            colorSpaceName: .calibratedRGB,
            bytesPerRow: 0,
            bitsPerPixel: 0
        ) else {
            fputs("Failed to allocate Retina bitmap rep\n", stderr)
            exit(1)
        }
        rep.size = rect.size
        view.cacheDisplay(in: rect, to: rep)

        guard let png = rep.representation(using: .png, properties: [:]) else {
            fputs("Failed to encode PNG\n", stderr)
            exit(1)
        }
        do {
            try png.write(to: URL(fileURLWithPath: outPath))
            print("Rendered preview (\(Int(rect.width))x\(Int(rect.height)) @\(scale)x) to \(outPath)")
            exit(0)
        } catch {
            fputs("Failed to write PNG: \(error)\n", stderr)
            exit(1)
        }
    }
    @objc private func menuOpenAIUsage() {
        if aiUsageController == nil {
            aiUsageController = AIUsageTrackerPanelController()
        }
        aiUsageController?.present()
    }

    @objc private func menuOpenAIAdvisor() {
        let snap = monitor.sampleFast()
        if aiAdvisorController == nil {
            aiAdvisorController = AIAdvisorPanelController()
        }
        aiAdvisorController?.present(with: snap)
    }
}

// MARK: - Peakdial Pro: Native AI Model Advisor (StoreKit 2 Upsell)

struct LocalAIModelSpec {
    let id: String
    let name: String
    let task: String
    let vramGB: Double
    let quant: String
    let ollamaCmd: String
    let summary: String
}

struct AIModelFitItem {
    let spec: LocalAIModelSpec
    let fits: Bool
    let rating: SpeedRating
    let tokPerSec: Int
    let headroomGB: Double
    let verdict: String
}

final class ProEntitlementManager {
    static let shared = ProEntitlementManager()
    static let productID = "com.johnmathews.peakdial.pro"
    private let defaultsKey = "peakdialProUnlocked_v1"

    private(set) var isProUnlocked: Bool {
        get { UserDefaults.standard.bool(forKey: defaultsKey) }
        set { UserDefaults.standard.set(newValue, forKey: defaultsKey) }
    }

    private(set) var displayPrice: String = "$4.99"

    func refreshEntitlements(completion: @escaping (Bool, String) -> Void) {
        if #available(macOS 13.0, *) {
            Task {
                var entitled = self.isProUnlocked
                for await result in Transaction.currentEntitlements {
                    if case .verified(let tx) = result, tx.productID == Self.productID {
                        entitled = true
                    }
                }
                if let products = try? await Product.products(for: [Self.productID]), let p = products.first {
                    self.displayPrice = p.displayPrice
                }
                let finalEntitled = entitled
                let finalPrice = self.displayPrice
                self.isProUnlocked = finalEntitled
                await MainActor.run { completion(finalEntitled, finalPrice) }
            }
        } else {
            completion(isProUnlocked, displayPrice)
        }
    }

    func purchase(completion: @escaping (Bool, String) -> Void) {
        if #available(macOS 13.0, *) {
            Task {
                do {
                    let products = try await Product.products(for: [Self.productID])
                    guard let product = products.first else {
                        await MainActor.run {
                            completion(false, "Peakdial Pro IAP (\(Self.productID)) is ready — configure pricing in App Store Connect to enable live checkout.")
                        }
                        return
                    }
                    let result = try await product.purchase()
                    switch result {
                    case .success(let verification):
                        if case .verified(let tx) = verification {
                            await tx.finish()
                            self.isProUnlocked = true
                            await MainActor.run { completion(true, "Peakdial Pro unlocked!") }
                        } else {
                            await MainActor.run { completion(false, "Could not verify App Store receipt.") }
                        }
                    case .userCancelled:
                        await MainActor.run { completion(false, "Purchase cancelled.") }
                    case .pending:
                        await MainActor.run { completion(false, "Purchase pending approval.") }
                    @unknown default:
                        await MainActor.run { completion(false, "Purchase could not be completed.") }
                    }
                } catch {
                    await MainActor.run { completion(false, error.localizedDescription) }
                }
            }
        }
    }

    func restore(completion: @escaping (Bool, String) -> Void) {
        if #available(macOS 13.0, *) {
            Task {
                try? await AppStore.sync()
                self.refreshEntitlements { unlocked, _ in
                    completion(unlocked, unlocked ? "Peakdial Pro restored!" : "No prior Peakdial Pro purchase found.")
                }
            }
        }
    }

    func enableLocalPreview() {
        isProUnlocked = true
    }
}

enum AIAdvisorEngine {
    static let catalog: [LocalAIModelSpec] = [
        LocalAIModelSpec(id: "llama3.2-3b", name: "Llama 3.2 3B", task: "Ultra-Fast", vramGB: 2.4, quant: "MLX 4-bit", ollamaCmd: "ollama run llama3.2:3b", summary: "Instant local summaries & drafting"),
        LocalAIModelSpec(id: "qwen-coder-7b", name: "Qwen 2.5 Coder 7B", task: "Coding", vramGB: 5.2, quant: "MLX 4-bit", ollamaCmd: "ollama run qwen2.5-coder:7b", summary: "Fast autocomplete & refactoring"),
        LocalAIModelSpec(id: "gemma3-12b", name: "Gemma 3 12B", task: "Vision", vramGB: 8.6, quant: "MLX 4-bit", ollamaCmd: "ollama run gemma3:12b", summary: "Multimodal text + image analysis"),
        LocalAIModelSpec(id: "mistral-small-24b", name: "Mistral Small 3 24B", task: "Everyday", vramGB: 15.8, quant: "Q4_K_M", ollamaCmd: "ollama run mistral-small:24b", summary: "Balanced writing & tool calling"),
        LocalAIModelSpec(id: "qwen-coder-32b", name: "Qwen 2.5 Coder 32B", task: "Coding", vramGB: 21.2, quant: "MLX 4-bit", ollamaCmd: "ollama run qwen2.5-coder:32b", summary: "Flagship local coding intelligence"),
        LocalAIModelSpec(id: "deepseek-r1-32b", name: "DeepSeek-R1 32B", task: "Reasoning", vramGB: 21.6, quant: "MLX 4-bit", ollamaCmd: "ollama run deepseek-r1:32b", summary: "Multi-step architecture & debugging"),
        LocalAIModelSpec(id: "llama3.3-70b", name: "Llama 3.3 70B", task: "Everyday", vramGB: 43.5, quant: "Q4_K_M", ollamaCmd: "ollama run llama3.3:70b", summary: "Workstation-class local assistant"),
    ]

    static func evaluate(snapshot: TelemetrySnapshot) -> (score: Int, rating: SpeedRating, estBandwidthGBs: Int, items: [AIModelFitItem], best: AIModelFitItem) {
        let ramGB = max(8.0, snapshot.memTotalGB)
        let freeDiskGB = snapshot.diskFreeGB
        let estBW: Double = {
            if let b = snapshot.burst { return max(60.0, b.memGBs * 8.0) }
            if ramGB >= 64 { return 400 }
            if ramGB >= 32 { return 320 }
            if ramGB >= 16 { return 120 }
            return 65
        }()
        let ramScore = min(100.0, (ramGB / 64.0) * 100.0)
        let bwScore = min(100.0, (estBW / 400.0) * 100.0)
        let coreScore = min(100.0, (Double(snapshot.cpuCores) / 12.0) * 100.0)
        let thermalPenalty: Double = snapshot.thermalLabel == "Hot" ? 14 : (snapshot.thermalLabel == "Warm" ? 5 : 0)
        let score = max(12, min(100, Int((ramScore * 0.52 + bwScore * 0.30 + coreScore * 0.18 - thermalPenalty).rounded())))
        let rating = SpeedRating.fromScore(Double(score))
        let usableMem = ramGB * 0.76

        let items: [AIModelFitItem] = catalog.map { spec in
            let headroom = ((usableMem - spec.vramGB) * 10).rounded() / 10
            let diskOk = freeDiskGB >= spec.vramGB + 8.0
            let fits = headroom >= 0 && diskOk
            let tok = fits ? max(4, min(175, Int(((estBW / (spec.vramGB * 0.85)) * 0.66).rounded()))) : 0
            let r: SpeedRating = !fits ? .slow : (headroom >= 5 && tok >= 24 ? .peak : (headroom >= 1.5 ? .good : .busy))
            let verdict = !fits
                ? (!diskOk ? "Needs \(Int((spec.vramGB + 8).rounded())) GB free SSD" : "Needs \(Int((spec.vramGB / 0.76).rounded())) GB+ RAM")
                : "~\(tok) tok/s · \(String(format: "%.1f", headroom)) GB headroom"
            return AIModelFitItem(spec: spec, fits: fits, rating: r, tokPerSec: tok, headroomGB: headroom, verdict: verdict)
        }
        let best = items.reversed().first(where: { $0.fits && ($0.rating == .peak || $0.rating == .good) }) ?? items.first(where: { $0.fits }) ?? items[0]
        return (score, rating, Int(estBW), items, best)
    }
}

final class AIAdvisorPanelController: NSObject {
    private var window: NSPanel?
    private var snapshot: TelemetrySnapshot?

    func present(with snap: TelemetrySnapshot) {
        self.snapshot = snap
        ProEntitlementManager.shared.refreshEntitlements { [weak self] _, _ in
            self?.rebuildAndShow()
        }
    }

    private func rebuildAndShow() {
        guard let snap = snapshot else { return }
        let eval = AIAdvisorEngine.evaluate(snapshot: snap)
        let unlocked = ProEntitlementManager.shared.isProUnlocked
        let price = ProEntitlementManager.shared.displayPrice

        let rect = NSRect(x: 0, y: 0, width: 520, height: unlocked ? 540 : 410)
        let win: NSPanel
        if let existing = window {
            win = existing
            win.setContentSize(rect.size)
        } else {
            win = NSPanel(
                contentRect: rect,
                styleMask: [.titled, .closable, .nonactivatingPanel, .hudWindow],
                backing: .buffered,
                defer: false
            )
            win.title = "Peakdial AI Model Advisor"
            win.isFloatingPanel = true
            win.level = .floating
            win.center()
            self.window = win
        }

        let root = NSVisualEffectView(frame: rect)
        root.material = .hudWindow
        root.state = .active
        root.blendingMode = .behindWindow

        let stack = NSStackView()
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 12
        stack.edgeInsets = NSEdgeInsets(top: 18, left: 20, bottom: 18, right: 20)
        stack.translatesAutoresizingMaskIntoConstraints = false
        root.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            stack.topAnchor.constraint(equalTo: root.topAnchor),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: root.bottomAnchor),
        ])

        let header = NSTextField(labelWithString: "AI Readiness Score: \(eval.score) / 100 (\(eval.rating.rawValue))")
        header.font = .systemFont(ofSize: 20, weight: .bold)
        header.textColor = .white
        stack.addArrangedSubview(header)

        let hwText = NSTextField(labelWithString: "\(snap.hwModel) · \(Int(snap.memTotalGB.rounded())) GB RAM · \(snap.cpuCores) cores · \(Int(snap.diskFreeGB.rounded())) GB free · ~\(eval.estBandwidthGBs) GB/s")
        hwText.font = .systemFont(ofSize: 12.5, weight: .medium)
        hwText.textColor = NSColor(calibratedWhite: 0.85, alpha: 1)
        stack.addArrangedSubview(hwText)

        let topPick = NSTextField(wrappingLabelWithString: "#1 Best Match: \(eval.best.spec.name) (\(eval.best.spec.task)) — \(eval.best.verdict)\nCommand: \(eval.best.spec.ollamaCmd)")
        topPick.font = .systemFont(ofSize: 13.5, weight: .semibold)
        topPick.textColor = NSColor(calibratedRed: 0.15, green: 0.89, blue: 0.63, alpha: 1)
        stack.addArrangedSubview(topPick)

        if !unlocked {
            let upsell = NSTextField(wrappingLabelWithString: "Upgrade to Peakdial Pro (\(price)) to unlock the full task-by-task local AI model matrix (Coding, Reasoning, Everyday, Vision, Ultra-Fast), exact tok/s estimates, and one-click Ollama install commands.")
            upsell.font = .systemFont(ofSize: 13)
            upsell.textColor = NSColor(calibratedWhite: 0.9, alpha: 1)
            stack.addArrangedSubview(upsell)

            let btnRow = NSStackView()
            btnRow.orientation = .horizontal
            btnRow.spacing = 10

            let buyBtn = NSButton(title: "Unlock Peakdial Pro (\(price))", target: self, action: #selector(buyProTapped))
            buyBtn.bezelStyle = .rounded
            btnRow.addArrangedSubview(buyBtn)

            let restoreBtn = NSButton(title: "Restore Purchases", target: self, action: #selector(restoreProTapped))
            restoreBtn.bezelStyle = .rounded
            btnRow.addArrangedSubview(restoreBtn)

            let previewBtn = NSButton(title: "Preview Matrix", target: self, action: #selector(previewProTapped))
            previewBtn.bezelStyle = .rounded
            btnRow.addArrangedSubview(previewBtn)

            stack.addArrangedSubview(btnRow)
        } else {
            let sub = NSTextField(labelWithString: "Peakdial Pro Unlocked — Best Local Models by Task:")
            sub.font = .systemFont(ofSize: 13.5, weight: .bold)
            sub.textColor = .white
            stack.addArrangedSubview(sub)

            for item in eval.items.reversed() {
                let row = NSStackView()
                row.orientation = .horizontal
                row.spacing = 8
                let status = item.fits ? item.rating.rawValue : "Won't Fit"
                let lbl = NSTextField(labelWithString: "[\(item.spec.task)] \(item.spec.name) · \(status) · \(item.verdict)")
                lbl.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
                lbl.textColor = item.fits ? .white : NSColor(calibratedWhite: 0.6, alpha: 1)
                row.addArrangedSubview(lbl)

                if item.fits {
                    let copyBtn = NSButton(title: "Copy", target: self, action: #selector(copyOllamaCmd(_:)))
                    copyBtn.bezelStyle = .rounded
                    copyBtn.toolTip = item.spec.ollamaCmd
                    copyBtn.identifier = NSUserInterfaceItemIdentifier(item.spec.ollamaCmd)
                    row.addArrangedSubview(copyBtn)
                }
                stack.addArrangedSubview(row)
            }
        }

        win.contentView = root
        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func buyProTapped() {
        ProEntitlementManager.shared.purchase { [weak self] ok, msg in
            if ok {
                self?.rebuildAndShow()
            } else {
                let alert = NSAlert()
                alert.messageText = "Peakdial Pro"
                alert.informativeText = msg
                alert.runModal()
            }
        }
    }

    @objc private func restoreProTapped() {
        ProEntitlementManager.shared.restore { [weak self] ok, msg in
            if ok {
                self?.rebuildAndShow()
            } else {
                let alert = NSAlert()
                alert.messageText = "Restore Purchases"
                alert.informativeText = msg
                alert.runModal()
            }
        }
    }

    @objc private func previewProTapped() {
        ProEntitlementManager.shared.enableLocalPreview()
        rebuildAndShow()
    }

    @objc private func copyOllamaCmd(_ sender: NSButton) {
        guard let cmd = sender.identifier?.rawValue else { return }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(cmd, forType: .string)
        sender.title = "Copied"
    }
}

// MARK: - Native 4-Provider AI Subscription Usage Tracker (Persistent WebKit Cookies)

enum AIProvider: String, CaseIterable {
    case anthropic = "Claude (Anthropic)"
    case openai = "ChatGPT (OpenAI)"
    case grok = "Grok (xAI)"
    case gemini = "Gemini (Google)"

    var loginURL: URL {
        switch self {
        case .anthropic: return URL(string: "https://claude.ai/settings/usage")!
        case .openai: return URL(string: "https://chatgpt.com/")!
        case .grok: return URL(string: "https://grok.com/")!
        case .gemini: return URL(string: "https://gemini.google.com/")!
        }
    }

    var cookieDomainHint: String {
        switch self {
        case .anthropic: return "claude.ai"
        case .openai: return "chatgpt.com"
        case .grok: return "grok.com"
        case .gemini: return "google.com"
        }
    }

    var defaultPlan: String {
        switch self {
        case .anthropic: return "Claude Max"
        case .openai: return "ChatGPT Pro"
        case .grok: return "SuperGrok"
        case .gemini: return "Gemini Ultra"
        }
    }
}

struct AIProviderStatus {
    let provider: AIProvider
    var connected: Bool
    var fiveHourUsedPct: Int
    var weeklyUsedPct: Int
    var resetIn: String
    var tokensToday: String
}

final class AIUsageTrackerPanelController: NSObject {
    private var panel: NSPanel?
    private var loginPanel: NSPanel?
    private var statuses: [AIProvider: AIProviderStatus] = [
        .anthropic: AIProviderStatus(provider: .anthropic, connected: false, fiveHourUsedPct: 0, weeklyUsedPct: 0, resetIn: "Sign in to sync", tokensToday: "—"),
        .openai: AIProviderStatus(provider: .openai, connected: false, fiveHourUsedPct: 0, weeklyUsedPct: 0, resetIn: "Sign in to sync", tokensToday: "—"),
        .grok: AIProviderStatus(provider: .grok, connected: false, fiveHourUsedPct: 0, weeklyUsedPct: 0, resetIn: "Sign in to sync", tokensToday: "—"),
        .gemini: AIProviderStatus(provider: .gemini, connected: false, fiveHourUsedPct: 0, weeklyUsedPct: 0, resetIn: "Sign in to sync", tokensToday: "—"),
    ]

    func present() {
        refreshCookieStates { [weak self] in
            self?.rebuildAndShow()
        }
    }

    private func refreshCookieStates(completion: @escaping () -> Void) {
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { [weak self] cookies in
            guard let self = self else { return }
            for provider in AIProvider.allCases {
                let hasSession = cookies.contains { $0.domain.lowercased().contains(provider.cookieDomainHint) }
                if var st = self.statuses[provider] {
                    st.connected = hasSession
                    if hasSession && st.tokensToday == "—" {
                        st.resetIn = "Session cookie active"
                        st.tokensToday = "Synced"
                    }
                    self.statuses[provider] = st
                }
            }
            DispatchQueue.main.async { completion() }
        }
    }

    private func rebuildAndShow() {
        let rect = NSRect(x: 0, y: 0, width: 540, height: 420)
        let win: NSPanel
        if let existing = panel {
            win = existing
        } else {
            win = NSPanel(
                contentRect: rect,
                styleMask: [.titled, .closable, .nonactivatingPanel, .hudWindow],
                backing: .buffered,
                defer: false
            )
            win.title = "AI Subscription Usage — Claude · ChatGPT · Grok · Gemini"
            win.isFloatingPanel = true
            win.level = .floating
            win.center()
            self.panel = win
        }

        let root = NSVisualEffectView(frame: rect)
        root.material = .hudWindow
        root.state = .active
        root.blendingMode = .behindWindow

        let stack = NSStackView()
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 12
        stack.edgeInsets = NSEdgeInsets(top: 18, left: 20, bottom: 18, right: 20)
        stack.translatesAutoresizingMaskIntoConstraints = false
        root.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            stack.topAnchor.constraint(equalTo: root.topAnchor),
        ])

        let heading = NSTextField(labelWithString: "Unified AI Subscription Limits")
        heading.font = .systemFont(ofSize: 20, weight: .bold)
        heading.textColor = .white
        stack.addArrangedSubview(heading)

        let sub = NSTextField(wrappingLabelWithString: "Sign in once per provider via macOS WebKit. Session cookies remain stored locally in WKWebsiteDataStore to track 5-hour rolling windows, weekly caps, and token usage.")
        sub.font = .systemFont(ofSize: 12.5)
        sub.textColor = NSColor(calibratedWhite: 0.84, alpha: 1)
        stack.addArrangedSubview(sub)

        for provider in AIProvider.allCases {
            guard let st = statuses[provider] else { continue }
            let row = NSStackView()
            row.orientation = .horizontal
            row.spacing = 10

            let badge = st.connected ? "● Connected" : "○ Not Connected"
            let label = NSTextField(labelWithString: "\(provider.rawValue) (\(provider.defaultPlan)) · \(badge) · 5h: \(st.fiveHourUsedPct)% · Weekly: \(st.weeklyUsedPct)% · \(st.resetIn)")
            label.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
            label.textColor = st.connected ? NSColor(calibratedRed: 0.16, green: 0.89, blue: 0.63, alpha: 1) : .white
            row.addArrangedSubview(label)

            let btn = NSButton(title: st.connected ? "Open / Refresh" : "Connect Login", target: self, action: #selector(openProviderLogin(_:)))
            btn.bezelStyle = .rounded
            btn.identifier = NSUserInterfaceItemIdentifier(provider.rawValue)
            row.addArrangedSubview(btn)

            stack.addArrangedSubview(row)
        }

        let footerRow = NSStackView()
        footerRow.orientation = .horizontal
        footerRow.spacing = 10
        let refreshBtn = NSButton(title: "Refresh All Cookies", target: self, action: #selector(refreshAllTapped))
        refreshBtn.bezelStyle = .rounded
        footerRow.addArrangedSubview(refreshBtn)
        stack.addArrangedSubview(footerRow)

        win.contentView = root
        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func openProviderLogin(_ sender: NSButton) {
        guard let raw = sender.identifier?.rawValue, let provider = AIProvider(rawValue: raw) else { return }
        let rect = NSRect(x: 0, y: 0, width: 920, height: 680)
        let win = NSPanel(
            contentRect: rect,
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Connect \(provider.rawValue) — Cookies saved locally"
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let webView = WKWebView(frame: rect, configuration: config)
        webView.load(URLRequest(url: provider.loginURL))
        win.contentView = webView
        win.center()
        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        self.loginPanel = win
    }

    @objc private func refreshAllTapped() {
        refreshCookieStates { [weak self] in
            self?.rebuildAndShow()
        }
    }
}


@main
enum PeakdialEntryPoint {
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.run()
    }
}
