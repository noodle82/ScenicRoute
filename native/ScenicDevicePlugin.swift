import Foundation
import Capacitor
import AVFoundation
import Speech
import UIKit

/// First TestFlight audio-route prototype. Physical car validation remains required.
@objc(ScenicDevicePlugin)
public class ScenicDevicePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScenicDevicePlugin"
    public let jsName = "ScenicDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resumeAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setGameAppearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startListening", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopListening", returnType: CAPPluginReturnPromise)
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
    private var lastTranscripts: [String] = []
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
            // An interrupted session is inactive. Never reactivate it from its interruption handler.
            self.endListening(restorePlayback: false)
            self.notifyListeners("interruption", data: ["reason":"audio-interruption","state":"began"])
        })
        observation.append(NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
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
        // WebKit plays Joe in its own audio session. Native capture must coexist with it.
        if audio.category != .playback || audio.mode != .default || !audio.categoryOptions.contains(.mixWithOthers) {
            try audio.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        try audio.setActive(true)
    }
    private func route() -> [String:Any] {
        ["inputs":audio.currentRoute.inputs.map { ["type":$0.portType.rawValue,"name":$0.portName] },
         "outputs":audio.currentRoute.outputs.map { ["type":$0.portType.rawValue,"name":$0.portName] },
         "category":audio.category.rawValue,"mode":audio.mode.rawValue,
         "onDeviceRecognition":recognizer?.supportsOnDeviceRecognition ?? false,
         "speechAuthorised":SFSpeechRecognizer.authorizationStatus() == .authorized,
         "microphoneAuthorised":audio.recordPermission == .granted,
         "listening":listeningID != nil,"interrupted":audioInterrupted,"ios":UIDevice.current.systemVersion]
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
                try self.audio.setCategory(.playAndRecord, mode:.measurement, options:[.allowBluetoothA2DP,.defaultToSpeaker,.mixWithOthers])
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
                self.task=recognizer.recognitionTask(with:request) { [weak self] result,error in
                    DispatchQueue.main.async {
                        guard let self,self.listeningID != nil,self.listeningID == activeID else { return }
                        if let result {
                            self.lastTranscripts=[result.bestTranscription.formattedString]+result.transcriptions.dropFirst().prefix(4).map(\.formattedString)
                            self.settle?.cancel()
                            if result.isFinal { self.completeListening(); return }
                            let settle=DispatchWorkItem { [weak self] in self?.completeListening() }
                            self.settle=settle;DispatchQueue.main.asyncAfter(deadline:.now()+0.75,execute:settle)
                        } else if let error { self.failListening("recognition-failed",error.localizedDescription) }
                    }
                }
                engine.prepare();try engine.start()
                let timeout=DispatchWorkItem { [weak self] in self?.failListening("no-speech","No speech was heard.") }
                self.timeout=timeout;DispatchQueue.main.asyncAfter(deadline:.now()+8,execute:timeout)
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

}
