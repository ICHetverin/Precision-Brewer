//
//  ConnectionStatusView.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

import SwiftUI

struct ConnectionStatusView: View {
    let connectionState: ConnectionState
    var color: Color {
        switch connectionState {
        case .disconnected: .red
        case .connecting: .orange
        case .connected: .green
        case .connectionLost: .red
        }
    }
    
    var body: some View {
        HStack{
            Circle()
                .fill(color)
                .frame(width: 12, height: 12)
            
            Text(connectionState.title)
                .foregroundStyle(.secondary)
        }
    }
}
