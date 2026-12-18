import Foundation
import Capacitor
import AVFoundation
import Speech
import UIKit

/// First TestFlight audio-route prototype. Physical car validation remains required.
@objc(ScenicDevicePlugin)
public class ScenicDevicePlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {
    public let identifier = "ScenicDevicePlugin"
    public let jsName = "ScenicDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resumeAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setGameAppearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startListening", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopListening", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "playAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "inspectAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "decodeAudio", returnType: CAPPluginReturnPromise)
    ]
    private let audio = AVAudioSession.sharedInstance()
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var tapInstalled = false
    private var settle: DispatchWorkItem?
    private var timeout: DispatchWorkItem?
    private var observation: [NSObjectProtocol] = []
    private var listeningID: String?
    private var audioInterrupted = false
    private var playbackReady = false
    private var players: [String: ScenicAudioPlayback] = [:]
    private var lastTranscripts: [String] = []
    private let audioDecodeQueue = DispatchQueue(label: "uk.co.bluffle.scenicroute.audio-decode", qos: .userInitiated)
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-GB"))

    public override func load() {
        DispatchQueue.main.async { try? self.playback() }
        observation.append(NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            guard let self, let value = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else { return }
            if value == AVAudioSession.InterruptionType.ended.rawValue {
                self.audioInterrupted = false
                self.notifyListeners("interruption", data: ["reason":"audio-interruption","state":"ended"])
                return
            }
            guard value == AVAudioSession.InterruptionType.began.rawValue, !self.audioInterrupted else { return }
            self.audioInterrupted = true
            self.playbackReady = false
            self.stopAllAudio(reason: "interrupted")
            // An interrupted session is inactive. Never reactivate it from its interruption handler.
            self.endListening(restorePlayback: false)
            self.notifyListeners("interruption", data: ["reason":"audio-interruption","state":"began"])
        })
        observation.append(NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            self?.playbackReady = false
            self?.stopAllAudio(reason: "background")
            self?.endListening(restorePlayback: false); self?.notifyListeners("interruption", data: ["reason":"background","state":"began"])
        })
        observation.append(NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            self.notifyListeners("route", data: self.route())
            if self.listeningID != nil && self.audio.currentRoute.inputs.contains(where: { $0.portType != .builtInMic }) {
                self.failListening("audio-capture", "The microphone route changed. Use the phone microphone for this test.")
            }
        })
    }
    deinit { observation.forEach(NotificationCenter.default.removeObserver) }
    private func playback() throws {
        // Capture and all live playback share this session; WebKit only decodes PCM.
        if audio.category != .playback || audio.mode != .default || !audio.categoryOptions.contains(.mixWithOthers) {
            try audio.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        if !playbackReady { try audio.setActive(true); playbackReady = true }
    }
    private func route() -> [String:Any] {
        ["inputs":audio.currentRoute.inputs.map { ["type":$0.portType.rawValue,"name":$0.portName] },
         "outputs":audio.currentRoute.outputs.map { ["type":$0.portType.rawValue,"name":$0.portName] },
         "category":audio.category.rawValue,"mode":audio.mode.rawValue,
         "onDeviceRecognition":recognizer?.supportsOnDeviceRecognition ?? false,
         "speechAuthorised":SFSpeechRecognizer.authorizationStatus() == .authorized,
         "microphoneAuthorised":audio.recordPermission == .granted,
         "listening":listeningID != nil,"interrupted":audioInterrupted,"ios":UIDevice.current.systemVersion,
         "audioBackend":"native-avplayer","audioDecodeBackend":"native-avfoundation","activeAudioChannels":Array(players.keys).sorted()]
    }
    @objc func status(_ call: CAPPluginCall) { DispatchQueue.main.async { call.resolve(self.route()) } }
    @objc func setGameAppearance(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            (self.bridge?.viewController as? ScenicViewController)?.setGameAppearance(call.getBool("playing") ?? false)
            call.resolve()
        }
    }
    @objc func resumeAudio(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard UIApplication.shared.applicationState == .active else {
                call.reject("Return to the app before resuming.", "audio-unavailable"); return
            }
            do {
                self.endListening(restorePlayback: false)
                try self.playback()
                self.audioInterrupted = false
                call.resolve(self.route())
            } catch { call.reject("Audio is still unavailable. End the interruption, then tap Play again.", "audio-unavailable") }
        }
    }
    @objc public override func requestPermissions(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { speech in
            AVAudioSession.sharedInstance().requestRecordPermission { mic in
                DispatchQueue.main.async { call.resolve(["microphone":mic,"speech":speech == .authorized,"onDevice":self.recognizer?.supportsOnDeviceRecognition ?? false]) }
            }
        }
    }
    @objc func startListening(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.endListening()
            guard !self.audioInterrupted, UIApplication.shared.applicationState == .active else {
                call.reject("Audio is interrupted. Tap Play when ready.", "audio-unavailable"); return
            }
            guard SFSpeechRecognizer.authorizationStatus() == .authorized, self.audio.recordPermission == .granted else {
                call.reject("Allow microphone and speech recognition in Advanced settings first.","not-allowed"); return
            }
            guard let recognizer = self.recognizer, recognizer.isAvailable, recognizer.supportsOnDeviceRecognition else {
                call.reject("Offline English speech recognition is unavailable on this iPhone. No cloud recognition has been started.","on-device-unavailable"); return
            }
            do {
                // Deliberately omit HFP. It can make the head unit display a call.
                self.stopAudioChannel("speech", reason: "listening")
                self.stopAudioChannel("clue", reason: "listening")
                self.playbackReady = false
                try self.audio.setCategory(.playAndRecord, mode:.default, options:[.allowBluetoothA2DP,.defaultToSpeaker,.mixWithOthers])
                try self.audio.setActive(true)
                guard let mic = self.audio.availableInputs?.first(where: { $0.portType == .builtInMic }) else {
                    throw NSError(domain:"ScenicAudio",code:1,userInfo:[NSLocalizedDescriptionKey:"The phone microphone is unavailable."])
                }
                try self.audio.setPreferredInput(mic)
                guard self.audio.currentRoute.inputs.allSatisfy({ $0.portType == .builtInMic }),
                      !self.audio.currentRoute.outputs.contains(where: { $0.portType == .bluetoothHFP }) else {
                    throw NSError(domain:"ScenicAudio",code:2,userInfo:[NSLocalizedDescriptionKey:"The car selected its hands-free call route. Listening has stopped."])
                }
                let engine=AVAudioEngine(), request=SFSpeechAudioBufferRecognitionRequest()
                request.requiresOnDeviceRecognition=true
                request.shouldReportPartialResults=true
                request.taskHint = .dictation
                request.contextualStrings=Array((call.getArray("phrases",String.self) ?? []).prefix(40))
                self.engine=engine; self.request=request
                self.listeningID=call.getString("id") ?? UUID().uuidString
                let input=engine.inputNode, format=input.outputFormat(forBus:0)
                guard format.sampleRate>0,format.channelCount>0 else { throw NSError(domain:"ScenicAudio",code:3,userInfo:[NSLocalizedDescriptionKey:"No microphone audio format."]) }
                input.installTap(onBus:0,bufferSize:1024,format:format) { buffer,_ in request.append(buffer) }
                self.tapInstalled=true
                let activeID=self.listeningID
                let settlingDelay: TimeInterval = call.getBool("multiName") == true ? 1.6 : 0.75
                self.task=recognizer.recognitionTask(with:request) { [weak self] result,error in
                    DispatchQueue.main.async {
                        guard let self,self.listeningID != nil,self.listeningID == activeID else { return }
                        if let result {
                            self.lastTranscripts=[result.bestTranscription.formattedString]+result.transcriptions.dropFirst().prefix(4).map(\.formattedString)
                            self.settle?.cancel()
                            if result.isFinal { self.completeListening(); return }
                            let settle=DispatchWorkItem { [weak self] in self?.completeListening() }
                            self.settle=settle;DispatchQueue.main.asyncAfter(deadline:.now()+settlingDelay,execute:settle)
                        } else if let error { self.failListening("recognition-failed",error.localizedDescription) }
                    }
                }
                engine.prepare();try engine.start()
                let timeout=DispatchWorkItem { [weak self] in self?.failListening("no-speech","No speech was heard.") }
                self.timeout=timeout;DispatchQueue.main.asyncAfter(deadline:.now()+(call.getBool("multiName") == true ? 12 : 8),execute:timeout)
                call.resolve(self.route())
            } catch { self.endListening();call.reject(error.localizedDescription,"audio-capture") }
        }
    }
    private func completeListening() {
        guard let id=listeningID,!lastTranscripts.isEmpty else { return }
        let words=lastTranscripts;endListening()
        notifyListeners("speech",data:["id":id,"alternatives":words])
    }
    private func failListening(_ code:String,_ message:String) {
        guard let id=listeningID else { return };endListening()
        notifyListeners("speech",data:["id":id,"error":code,"message":message])
    }
    private func endListening(restorePlayback: Bool = true) {
        let hadCapture = engine != nil || listeningID != nil
        listeningID=nil;settle?.cancel();timeout?.cancel();settle=nil;timeout=nil
        engine?.stop();if tapInstalled { engine?.inputNode.removeTap(onBus:0) };tapInstalled=false
        request?.endAudio();task?.cancel();engine=nil;request=nil;task=nil;lastTranscripts=[]
        // Idle stop calls must not keep switching categories or reactivating audio.
        if hadCapture && restorePlayback && !audioInterrupted && UIApplication.shared.applicationState == .active { try? playback() }
    }
    @objc func stopListening(_ call:CAPPluginCall) { DispatchQueue.main.async { self.endListening();call.resolve() } }

    // Every live sound uses AVAudioPlayer in this process, alongside the capture
    // engine. WebKit is used only to decode/process PCM, never for live output.
    private func audioPlayer(for call: CAPPluginCall) throws -> AVAudioPlayer {
        if let encoded = call.getString("wavBase64") {
            guard encoded.count < 17000000, let data = Data(base64Encoded: encoded), data.count > 44, data.count < 12582912 else {
                throw NSError(domain:"ScenicAudio",code:10,userInfo:[NSLocalizedDescriptionKey:"Invalid prepared audio."])
            }
            return try AVAudioPlayer(data:data)
        }
        return try AVAudioPlayer(contentsOf:bundledAudioURL(call.getString("path")))
    }
    private func bundledAudioURL(_ value: String?) throws -> URL {
        guard var path = value, let base = Bundle.main.resourceURL?.appendingPathComponent("public", isDirectory:true) else {
            throw NSError(domain:"ScenicAudio",code:11,userInfo:[NSLocalizedDescriptionKey:"Missing bundled recording."])
        }
        if path.hasPrefix("./") { path.removeFirst(2) }
        guard !path.hasPrefix("/"), !path.contains(":"), !path.split(separator:"/").contains(".."), path.count < 300 else {
            throw NSError(domain:"ScenicAudio",code:12,userInfo:[NSLocalizedDescriptionKey:"Only bundled audio can play."])
        }
        let file = base.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(base.standardizedFileURL.path + "/") else {
            throw NSError(domain:"ScenicAudio",code:13,userInfo:[NSLocalizedDescriptionKey:"Invalid recording path."])
        }
        return file
    }
    @objc func decodeAudio(_ call: CAPPluginCall) {
        let path = call.getString("path")
        audioDecodeQueue.async {
            do {
                let file = try AVAudioFile(forReading:self.bundledAudioURL(path), commonFormat:.pcmFormatFloat32, interleaved:false)
                let format = file.processingFormat
                guard file.length > 0, format.sampleRate > 0, file.length <= Int64(format.sampleRate * 90),
                      format.channelCount >= 1, format.channelCount <= 2,
                      let input = AVAudioPCMBuffer(pcmFormat:format, frameCapacity:AVAudioFrameCount(file.length)) else {
                    throw NSError(domain:"ScenicAudio",code:20,userInfo:[NSLocalizedDescriptionKey:"Invalid bundled audio format or length."])
                }
                try file.read(into:input)
                guard input.frameLength > 0,
                      let target = AVAudioFormat(commonFormat:.pcmFormatFloat32, sampleRate:24000, channels:format.channelCount, interleaved:false) else {
                    throw NSError(domain:"ScenicAudio",code:21,userInfo:[NSLocalizedDescriptionKey:"Bundled recording contains no samples."])
                }
                let output: AVAudioPCMBuffer
                if format.sampleRate == target.sampleRate {
                    output = input
                } else {
                    let capacity = AVAudioFrameCount(ceil(Double(input.frameLength) * target.sampleRate / format.sampleRate) + 1024)
                    guard let converter = AVAudioConverter(from:format, to:target),
                          let converted = AVAudioPCMBuffer(pcmFormat:target, frameCapacity:capacity) else {
                        throw NSError(domain:"ScenicAudio",code:22,userInfo:[NSLocalizedDescriptionKey:"Bundled audio conversion is unavailable."])
                    }
                    var supplied = false
                    var conversionError: NSError?
                    let status = converter.convert(to:converted, error:&conversionError) { _, inputStatus in
                        if supplied { inputStatus.pointee = .endOfStream; return nil }
                        supplied = true; inputStatus.pointee = .haveData; return input
                    }
                    if let conversionError { throw conversionError }
                    guard status != .error, converted.frameLength > 0 else {
                        throw NSError(domain:"ScenicAudio",code:23,userInfo:[NSLocalizedDescriptionKey:"Bundled audio conversion produced no samples."])
                    }
                    output = converted
                }
                guard let channels = output.floatChannelData, output.frameLength > 0 else {
                    throw NSError(domain:"ScenicAudio",code:24,userInfo:[NSLocalizedDescriptionKey:"Bundled audio samples are unavailable."])
                }
                let count = Int(output.frameLength) * MemoryLayout<Float>.size
                let data = (0..<Int(output.format.channelCount)).map { Data(bytes:channels[$0], count:count).base64EncodedString() }
                call.resolve(["backend":"native-avfoundation","sampleFormat":"f32le","sampleRate":24000,"frames":Int(output.frameLength),"channelData":data])
            } catch { call.reject(error.localizedDescription,"audio-decode") }
        }
    }
    @objc func inspectAudio(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            do { let player = try self.audioPlayer(for:call);call.resolve(["duration":player.duration,"channels":player.numberOfChannels,"sampleRate":player.format.sampleRate,"backend":"native-avplayer"]) }
            catch { call.reject(error.localizedDescription,"audio-decode") }
        }
    }
    @objc func playAudio(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let id = call.getString("id"), let channel = call.getString("channel"), ["speech","clue","music","cue"].contains(channel) else {
                call.reject("Invalid audio request.","audio-request");return
            }
            guard UIApplication.shared.applicationState == .active, !self.audioInterrupted else {
                call.reject("Audio is interrupted. Tap Play when ready.","audio-unavailable");return
            }
            do {
                if channel == "speech" { self.endListening() }
                if self.listeningID == nil { try self.playback() }
                self.stopAudioChannel(channel,reason:"replaced")
                let player = try self.audioPlayer(for:call)
                let loopUntil = channel == "music" ? call.getDouble("loopUntilMs") : nil
                let loopSeconds = loopUntil.map { max(0, min(1800, $0 / 1000 - Date().timeIntervalSince1970)) }
                if loopUntil != nil { player.numberOfLoops = -1 }
                var offset = max(0,call.getDouble("offset") ?? 0)
                if let deadline = call.getDouble("deadlineMs") { offset = max(0,player.duration - (deadline / 1000 - Date().timeIntervalSince1970)) }
                guard offset < player.duration else { call.resolve(["duration":player.duration,"completed":true]);self.notifyListeners("audio",data:["id":id,"channel":channel,"type":"ended"]);return }
                player.currentTime = offset
                player.volume = Float(max(0,min(1,call.getDouble("volume") ?? 1)))
                player.delegate = self
                let entry = ScenicAudioPlayback(id:id,player:player)
                self.players[channel] = entry
                guard player.prepareToPlay(), player.play() else { throw NSError(domain:"ScenicAudio",code:14,userInfo:[NSLocalizedDescriptionKey:"Native audio output could not start."]) }
                let timeout = DispatchWorkItem { [weak self] in
                    guard let self, self.players[channel]?.id == id else { return }
                    self.stopAudioChannel(channel,reason:loopUntil != nil ? "completed" : "playback-timeout",eventType:loopUntil != nil ? "ended" : "error")
                }
                entry.timeout = timeout
                DispatchQueue.main.asyncAfter(deadline:.now()+(loopSeconds ?? max(3,player.duration-offset+3)),execute:timeout)
                call.resolve(["duration":loopSeconds ?? player.duration,"offset":offset,"backend":"native-avplayer"])
            } catch { self.stopAudioChannel(channel,reason:"start-failed");call.reject(error.localizedDescription,"audio-playback") }
        }
    }
    @objc func stopAudio(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let channel = call.getString("channel") {
                if let id = call.getString("id"), self.players[channel]?.id != id { call.resolve();return }
                self.stopAudioChannel(channel,reason:"canceled")
            } else { self.stopAllAudio(reason:"canceled") }
            call.resolve()
        }
    }
    private func stopAudioChannel(_ channel:String,reason:String,eventType:String = "stopped") {
        guard let entry = players.removeValue(forKey:channel) else { return }
        entry.timeout?.cancel();entry.player.delegate=nil;entry.player.stop()
        notifyListeners("audio",data:["id":entry.id,"channel":channel,"type":eventType,"message":reason])
    }
    private func stopAllAudio(reason:String) { for channel in Array(players.keys) { stopAudioChannel(channel,reason:reason) } }
    public func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool) {
        guard let channel = players.first(where: { $0.value.player === player })?.key else { return }
        stopAudioChannel(channel,reason:flag ? "completed" : "playback-failed",eventType:flag ? "ended" : "error")
    }
    public func audioPlayerDecodeErrorDidOccur(_ player:AVAudioPlayer,error:Error?) {
        guard let channel = players.first(where: { $0.value.player === player })?.key else { return }
        stopAudioChannel(channel,reason:error?.localizedDescription ?? "Audio decoding failed.",eventType:"error")
    }

}

private final class ScenicAudioPlayback {
    let id:String
    let player:AVAudioPlayer
    var timeout:DispatchWorkItem?
    init(id:String,player:AVAudioPlayer) { self.id=id;self.player=player }
}
