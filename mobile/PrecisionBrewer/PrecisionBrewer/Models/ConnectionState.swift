//
//  ConnectionState.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 06/12/2026.
//

enum ConnectionState {
    case disconnected
    case connecting
    case connected
    case connectionLost
    
    var title: String {
        switch self {
        case .disconnected: "Disconnected"
        case .connecting: "Connecting"
        case .connected: "Connected"
        case .connectionLost: "Connection lost"
        }
    }
    
    var isConnected: Bool {
        self == .connected
    }
}
