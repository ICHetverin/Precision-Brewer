//
//  ContentView.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 06/12/2026.
//

import SwiftUI

struct ContentView: View {
    @State private var isConnected = false
    
    @State private var targetMass = 250.0
    @State private var currentMass = 0.0
    
    var body: some View {
        VStack(spacing: 12){
            Text("Precision Brewer")
                .font(.title)
                .bold()
            
            Text("Smart Coffee Scale")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .padding(.bottom, 25)
            
            
            HStack{
                Circle()
                    .fill(isConnected ? .green : .red )
                    .frame(width: 12, height: 12)
                
                Text(isConnected ? "Connected" : "Disconnected")
                    .foregroundStyle(.secondary)
            }
            .padding(.bottom, 30)
            
            
            Text("\(currentMass.formatted(.number.precision(.fractionLength(1)))) g")
                .font(.system(size: 80))
                .monospacedDigit()
                .bold()
            
            
            Text("00:00")
                .font(.system(size: 40))
                .padding(.bottom, 10)
            
            
            Text("Target: \(targetMass.formatted(.number.precision(.fractionLength(1)))) g")
                
            ProgressView(value: currentMass, total: targetMass)
                .padding(.horizontal, 60)
                .padding(.bottom, 20)
            
            
            HStack{
                Button {
                    currentMass += 10
                    print("Current mass: \(currentMass)")
                } label: {
                    Text("+10 g")
                        .frame(width: 60, height: 50)
                }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.roundedRectangle)
                .disabled(!isConnected)
                
                Button {
                    currentMass = 0
                    print("Tared")
                } label: {
                    Text("Tare")
                        .frame(width: 60, height: 50)
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.roundedRectangle)
                .disabled(!isConnected)
            }
            .padding(.bottom, 50)
            
            
            Button(){
                isConnected.toggle()
                print("Подключено")
            } label: {
                Text(isConnected ? "Disconnect" : "Connect")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .padding(.horizontal, 64)
        }
    }
}

#Preview {
    ContentView()
}
