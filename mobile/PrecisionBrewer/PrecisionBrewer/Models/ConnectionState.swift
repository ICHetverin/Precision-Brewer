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
        case .disconnected: "Нет соединения"
        case .connecting: "Подключение…"
        case .connected: "Подключено"
        case .connectionLost: "Связь потеряна"
        }
    }
    
    var isConnected: Bool {
        self == .connected
    }
}
